import { and, eq } from 'drizzle-orm';
import express, { type ErrorRequestHandler, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { addresses, authSessions, users } from '../../db/schema.mts';
import { finishGoogle, googleEnabled, startGoogle } from './google.mts';
import { resetEnabled, resetPassword, sendReset } from './reset.mts';
import {
  AuthError,
  cookieOptions,
  emailInput,
  hashPassword,
  passwordInput,
  requestOrigin,
  sessionCookieName,
  tokenInput,
  verifyPassword,
} from './security.mts';
import { db } from '../database.mts';
import { getSessionUser, issueSession, publicUser, sessionDigest } from './store.mts';

export const authRouter = express.Router();
export const accountRouter = express.Router();
export const adminRouter = express.Router();

export function startPrivateRoutes() {
  return express.Router().use(
    (req, res, next) => {
      res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        if (req.get('origin') !== requestOrigin(req).origin) {
          throw new AuthError(403, 'Yêu cầu phải được gửi từ cửa hàng.');
        }
        if (req.method !== 'DELETE' && !req.is('application/json')) {
          throw new AuthError(415, 'Dữ liệu gửi lên phải là JSON.');
        }
      }
      next();
    },
    express.json({ limit: '16kb' }),
  );
}

const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau.' },
});
const resetLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { message: 'Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.' },
});

const fullNameInput = z.string().trim().min(2).max(100);
const phoneInput = z
  .string()
  .trim()
  .regex(/^(?:0|\+84)[0-9]{9}$/);
const credentials = z.strictObject({ email: emailInput, password: passwordInput });
const registerInput = credentials.extend({ fullName: fullNameInput });
const profileInput = z.strictObject({ fullName: fullNameInput, phone: phoneInput.nullable() });
const addressInput = z.strictObject({
  recipientName: fullNameInput,
  phone: phoneInput,
  province: z.string().trim().min(1).max(100),
  district: z.string().trim().min(1).max(100),
  ward: z.string().trim().min(1).max(100),
  streetAddress: z.string().trim().min(3).max(200),
});

authRouter.get('/options', (_req, res) =>
  res.json({ google: googleEnabled(), passwordReset: resetEnabled() }),
);
authRouter.get('/me', async (req, res) => res.json(await getSessionUser(req)));
authRouter.get('/google', loginLimit, startGoogle);
authRouter.get('/google/callback', finishGoogle);

authRouter.post('/register', loginLimit, async (req, res) => {
  const input = registerInput.parse(req.body);
  const [user] = await db()
    .insert(users)
    .values({
      email: input.email,
      fullName: input.fullName,
      passwordHash: await hashPassword(input.password),
    })
    .onConflictDoNothing({ target: users.email })
    .returning(publicUser);
  if (!user) throw new AuthError(409, 'Email đã được sử dụng.');
  if (!(await issueSession(req, res, user.id)))
    throw new AuthError(403, 'Tài khoản chưa thể đăng nhập.');
  res.status(201).json(user);
});

function login(adminOnly: boolean) {
  return async (req: Request, res: express.Response) => {
    const input = credentials.parse(req.body);
    const [user] = await db()
      .select({ ...publicUser, active: users.active, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, input.email));
    const verified = await verifyPassword(input.password, user?.passwordHash);
    if (!verified || !user?.active || !user.passwordHash) {
      throw new AuthError(401, 'Email hoặc mật khẩu không đúng.');
    }
    if (adminOnly && user.role !== 'admin')
      throw new AuthError(403, 'Tài khoản này không có quyền quản trị.');
    if (!(await issueSession(req, res, user.id, user.passwordHash)))
      throw new AuthError(401, 'Vui lòng đăng nhập lại.');
    const { id, email, fullName, phone, role } = user;
    res.json({ id, email, fullName, phone, role });
  };
}

authRouter.post('/login', loginLimit, login(false));
authRouter.post('/admin-login', loginLimit, login(true));
authRouter.post('/logout', async (req, res) => {
  const tokenHash = sessionDigest(req);
  if (tokenHash) await db().delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
  res.clearCookie(sessionCookieName(req), cookieOptions(req)).sendStatus(204);
});

authRouter.post('/forgot-password', resetLimit, (req, res) => {
  const { email } = z.strictObject({ email: emailInput }).parse(req.body);
  if (!resetEnabled()) throw new AuthError(503, 'Dịch vụ email chưa được cấu hình.');
  const origin = requestOrigin(req);
  res.status(202).end();
  void sendReset(email, origin).catch(() =>
    console.error('Không thể gửi email khôi phục mật khẩu.'),
  );
});

authRouter.post('/reset-password', resetLimit, async (req, res) => {
  const { token, password } = z
    .strictObject({ token: tokenInput, password: passwordInput })
    .parse(req.body);
  if (!(await resetPassword(token, password)))
    throw new AuthError(400, 'Liên kết đã hết hạn hoặc đã được sử dụng.');
  res.clearCookie(sessionCookieName(req), cookieOptions(req)).sendStatus(204);
});

accountRouter.use(async (req, res, next) => {
  const user = await getSessionUser(req);
  if (!user) throw new AuthError(401, 'Vui lòng đăng nhập.');
  res.locals['user'] = user;
  next();
});

accountRouter.patch('/profile', async (req, res) => {
  const input = profileInput.parse(req.body);
  const [user] = await db()
    .update(users)
    .set(input)
    .where(eq(users.id, res.locals['user'].id))
    .returning(publicUser);
  res.json(user);
});

accountRouter.get('/addresses', async (_req, res) => {
  res.json(
    await db()
      .select()
      .from(addresses)
      .where(eq(addresses.userId, res.locals['user'].id))
      .orderBy(addresses.id),
  );
});
accountRouter.post('/addresses', async (req, res) => {
  const [address] = await db()
    .insert(addresses)
    .values({
      ...addressInput.parse(req.body),
      userId: res.locals['user'].id,
    })
    .returning();
  res.status(201).json(address);
});
function ownedAddress(req: Request, userId: string) {
  return and(eq(addresses.id, z.uuid().parse(req.params['id'])), eq(addresses.userId, userId));
}
accountRouter.patch('/addresses/:id', async (req, res) => {
  const [address] = await db()
    .update(addresses)
    .set(addressInput.parse(req.body))
    .where(ownedAddress(req, res.locals['user'].id))
    .returning();
  if (!address) throw new AuthError(404, 'Không tìm thấy địa chỉ.');
  res.json(address);
});
accountRouter.delete('/addresses/:id', async (req, res) => {
  const [address] = await db()
    .delete(addresses)
    .where(ownedAddress(req, res.locals['user'].id))
    .returning({ id: addresses.id });
  if (!address) throw new AuthError(404, 'Không tìm thấy địa chỉ.');
  res.sendStatus(204);
});

adminRouter.use(async (req, res, next) => {
  const user = await getSessionUser(req);
  if (!user) throw new AuthError(401, 'Vui lòng đăng nhập.');
  if (user.role !== 'admin') throw new AuthError(403, 'Tài khoản này không có quyền quản trị.');
  res.locals['user'] = user;
  next();
});
adminRouter.get('/access', (_req, res) => res.json(res.locals['user']));

export const authErrorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof AuthError) return res.status(error.status).json({ message: error.message });
  if (error instanceof z.ZodError || error instanceof SyntaxError) {
    return res
      .status(400)
      .json({ message: 'Thông tin không hợp lệ. Hãy kiểm tra các trường đã nhập.' });
  }
  if (error && typeof error === 'object' && 'status' in error && error.status === 413) {
    return res.status(413).json({ message: 'Dữ liệu gửi lên quá lớn.' });
  }
  return res.status(503).json({ message: 'Dịch vụ tài khoản đang gián đoạn. Hãy thử lại sau.' });
};
