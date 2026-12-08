import { and, eq, gt, lte, or } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { Request, Response } from 'express';
import { databaseConnectionString } from '../../db/connection.mts';
import { authSessions, users } from '../../db/schema.mts';
import {
  cookieOptions,
  digest,
  newToken,
  readCookie,
  sessionCookieName,
  tokenInput,
} from './security.mts';

function openDatabase() {
  return drizzle(
    new Pool({ connectionString: databaseConnectionString(), connectionTimeoutMillis: 5000 }),
  );
}
let database: ReturnType<typeof openDatabase> | undefined;
export function db() {
  return (database ??= openDatabase());
}

export const publicUser = {
  id: users.id,
  email: users.email,
  fullName: users.fullName,
  phone: users.phone,
  role: users.role,
};

const sessionDuration = 7 * 24 * 60 * 60 * 1000;
export function sessionDigest(req: Request): string {
  const token = readCookie(req, sessionCookieName(req));
  return tokenInput.safeParse(token).success && token ? digest(token) : '';
}

export async function getSessionUser(req: Request) {
  const tokenHash = sessionDigest(req);
  if (!tokenHash) return null;
  const [user] = await db()
    .select(publicUser)
    .from(authSessions)
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(
      and(
        eq(authSessions.tokenHash, tokenHash),
        gt(authSessions.expiresAt, new Date()),
        eq(users.active, true),
      ),
    );
  return user ?? null;
}

export async function issueSession(
  req: Request,
  res: Response,
  userId: string,
  passwordHash?: string,
) {
  const token = newToken();
  const oldTokenHash = sessionDigest(req);
  const issued = await db().transaction(async (tx) => {
    const [user] = await tx
      .select({ active: users.active, hash: users.passwordHash })
      .from(users)
      .where(eq(users.id, userId))
      .for('update');
    if (!user?.active || (passwordHash !== undefined && user.hash !== passwordHash)) return false;
    await tx
      .delete(authSessions)
      .where(
        or(
          eq(authSessions.tokenHash, oldTokenHash),
          and(eq(authSessions.userId, userId), lte(authSessions.expiresAt, new Date())),
        ),
      );
    await tx
      .insert(authSessions)
      .values({
        userId,
        tokenHash: digest(token),
        expiresAt: new Date(Date.now() + sessionDuration),
      });
    return true;
  });
  if (issued)
    res.cookie(sessionCookieName(req), token, { ...cookieOptions(req), maxAge: sessionDuration });
  return issued;
}
