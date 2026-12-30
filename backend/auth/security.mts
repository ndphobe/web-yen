import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Request } from 'express';
import { z } from 'zod';

export class AuthError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const emailInput = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const passwordInput = z.string().min(12).max(128);
export const tokenInput = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const newToken = () => randomBytes(32).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('base64url');

const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, scryptOptions, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt-v1:${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function verifyPassword(password: string, stored?: string | null): Promise<boolean> {
  const parsed = stored?.match(/^scrypt-v1:([0-9a-f]{32}):([0-9a-f]{128})$/);
  const key = await derive(password, parsed ? Buffer.from(parsed[1], 'hex') : Buffer.alloc(16));
  const expected = parsed ? Buffer.from(parsed[2], 'hex') : Buffer.alloc(64);
  return timingSafeEqual(key, expected) && Boolean(parsed);
}

const localHost = /^(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?$/;
export function configuredOrigin(): URL | undefined {
  const raw = process.env['APP_ORIGIN'];
  const origin = raw && URL.canParse(raw) ? new URL(raw) : undefined;
  if (
    origin &&
    (origin.protocol === 'https:' ||
      (origin.protocol === 'http:' && localHost.test(origin.host))) &&
    !origin.username &&
    !origin.password &&
    origin.pathname === '/' &&
    !origin.search &&
    !origin.hash
  )
    return origin;
  return undefined;
}

export function requestOrigin(req: Request): URL {
  const origin = configuredOrigin();
  if (origin) return origin;
  if (!process.env['APP_ORIGIN']) {
    const host = req.get('host');
    if (host && localHost.test(host)) return new URL(`http://${host}`);
  }
  throw new AuthError(503, 'Tính năng tài khoản cần được cấu hình.');
}

export function cookieOptions(req: Request, path = '/'): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: requestOrigin(req).protocol === 'https:',
    path,
  };
}

export function sessionCookieName(req: Request): string {
  return cookieOptions(req).secure ? '__Host-web_yen_session' : 'web_yen_session';
}

export function readCookie(req: Request, name: string): string | undefined {
  const prefix = `${name}=`;
  return req
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}
