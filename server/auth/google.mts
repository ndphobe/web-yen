import { and, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
import { z } from 'zod';
import { googleAccounts, users } from '../../db/schema.mts';
import {
  cookieOptions,
  digest,
  emailInput,
  newToken,
  readCookie,
  requestOrigin,
  tokenInput,
} from './security.mts';
import { db } from '../database.mts';
import { issueSession } from './store.mts';

const callback = '/api/auth/google/callback';
const flowInput = z.tuple([tokenInput, tokenInput, tokenInput]);
const flowCookie = (req: Request) =>
  cookieOptions(req).secure ? '__Host-web_yen_google' : 'web_yen_google';

function googleClient(req: Request) {
  const clientId = process.env['GOOGLE_CLIENT_ID'];
  const clientSecret = process.env['GOOGLE_CLIENT_SECRET'];
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    client: new OAuth2Client({
      clientId,
      clientSecret,
      redirectUri: new URL(callback, requestOrigin(req)).href,
    }),
  };
}

export function googleEnabled(): boolean {
  return Boolean(process.env['GOOGLE_CLIENT_ID'] && process.env['GOOGLE_CLIENT_SECRET']);
}

export function startGoogle(req: Request, res: Response) {
  const config = googleClient(req);
  if (!config) return res.redirect('/dang-nhap?google=unavailable');
  const state = newToken();
  const verifier = newToken();
  const nonce = newToken();
  res.cookie(flowCookie(req), [state, verifier, nonce].join('.'), {
    ...cookieOptions(req),
    maxAge: 5 * 60 * 1000,
  });
  const url = new URL(
    config.client.generateAuthUrl({
      scope: ['openid', 'email', 'profile'],
      state,
      code_challenge: digest(verifier),
      code_challenge_method: CodeChallengeMethod.S256,
    }),
  );
  url.searchParams.set('nonce', nonce);
  return res.redirect(url.href);
}

export async function finishGoogle(req: Request, res: Response) {
  const flow = flowInput.safeParse(readCookie(req, flowCookie(req))?.split('.'));
  res.clearCookie(flowCookie(req), cookieOptions(req));
  const config = googleClient(req);
  if (
    !config ||
    !flow.success ||
    req.query['state'] !== flow.data[0] ||
    typeof req.query['code'] !== 'string' ||
    req.query['code'].length > 2048
  ) {
    return res.redirect('/dang-nhap?google=failed');
  }

  try {
    const { client, clientId } = config;
    const { tokens } = await client.getToken({
      code: req.query['code'],
      codeVerifier: flow.data[1],
    });
    if (!tokens.id_token) return res.redirect('/dang-nhap?google=failed');
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
    const claims = ticket.getPayload();
    const email = emailInput.safeParse(claims?.email);
    const nonce = z.object({ nonce: tokenInput }).safeParse(claims);
    if (
      !claims?.sub ||
      !claims.email_verified ||
      !email.success ||
      !nonce.success ||
      nonce.data.nonce !== flow.data[2]
    ) {
      return res.redirect('/dang-nhap?google=failed');
    }
    const userId = await db().transaction(async (tx) => {
      const [identity] = await tx
        .select({ userId: googleAccounts.userId })
        .from(googleAccounts)
        .innerJoin(users, and(eq(googleAccounts.userId, users.id), eq(users.active, true)))
        .where(eq(googleAccounts.subject, claims.sub));
      if (identity) return identity.userId;
      const [user] = await tx
        .insert(users)
        .values({
          email: email.data,
          fullName: claims.name?.trim().slice(0, 100) || email.data,
        })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id });
      if (!user) return null;
      await tx.insert(googleAccounts).values({ userId: user.id, subject: claims.sub });
      return user.id;
    });
    if (!userId) return res.redirect('/dang-nhap?google=existing');
    if (!(await issueSession(req, res, userId))) return res.redirect('/dang-nhap?google=failed');
    return res.redirect('/tai-khoan');
  } catch {
    return res.redirect('/dang-nhap?google=failed');
  }
}
