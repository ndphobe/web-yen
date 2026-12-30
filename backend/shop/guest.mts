import type { Request, Response } from 'express';
import { cookieOptions, digest, newToken, readCookie, tokenInput } from '../auth/security.mts';

function name(req: Request): string {
  return cookieOptions(req).secure ? '__Host-web_yen_guest' : 'web_yen_guest';
}

export function guestDigest(req: Request): string | undefined {
  const token = tokenInput.safeParse(readCookie(req, name(req)));
  return token.success ? digest(token.data) : undefined;
}

export function ensureGuest(req: Request, res: Response): string {
  const known = guestDigest(req);
  if (known) return known;
  const token = newToken();
  res.cookie(name(req), token, { ...cookieOptions(req), maxAge: 30 * 24 * 60 * 60 * 1000 });
  return digest(token);
}
