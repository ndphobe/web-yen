import { and, eq, gt } from 'drizzle-orm';
import nodemailer from 'nodemailer';
import { authSessions, passwordResetTokens, users } from '../db/schema.mts';
import { digest, hashPassword, newToken } from './security.mts';
import { db } from '../database.mts';

export function resetEnabled(): boolean {
  return Boolean(process.env['SMTP_HOST'] && process.env['SMTP_FROM']);
}

export function resetMailTransport(requireTls: boolean) {
  const secure = process.env['SMTP_SECURE'] === 'true';
  const smtpUser = process.env['SMTP_USER'];
  return nodemailer.createTransport({
    host: process.env['SMTP_HOST'],
    port: Number(process.env['SMTP_PORT'] || (secure ? '465' : '587')),
    secure,
    requireTLS: requireTls && !secure,
    auth: smtpUser ? { user: smtpUser, pass: process.env['SMTP_PASSWORD'] ?? '' } : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });
}

export async function sendReset(email: string, origin: URL): Promise<void> {
  const token = newToken();
  const created = await db().transaction(async (tx) => {
    const [user] = await tx
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(and(eq(users.email, email), eq(users.active, true)))
      .for('update');
    if (!user?.passwordHash) return false;
    const reset = { tokenHash: digest(token), expiresAt: new Date(Date.now() + 20 * 60 * 1000) };
    await tx
      .insert(passwordResetTokens)
      .values({ userId: user.id, ...reset })
      .onConflictDoUpdate({ target: passwordResetTokens.userId, set: reset });
    return true;
  });
  if (!created) return;

  const transport = resetMailTransport(origin.protocol === 'https:');
  const link = new URL('/dat-lai-mat-khau', origin);
  link.hash = new URLSearchParams({ token }).toString();
  await transport.sendMail({
    to: email,
    from: process.env['SMTP_FROM'],
    subject: 'Đặt lại mật khẩu Yến sào Thu Thủy',
    text: `Mở liên kết sau để đặt lại mật khẩu. Liên kết hết hạn sau 20 phút.\n\n${link.href}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
  });
}

export async function resetPassword(token: string, password: string): Promise<boolean> {
  const tokenHash = digest(token);
  const [found] = await db()
    .select({ userId: passwordResetTokens.userId })
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        gt(passwordResetTokens.expiresAt, new Date()),
      ),
    );
  if (!found) return false;
  const passwordHash = await hashPassword(password);
  return db().transaction(async (tx) => {
    const [user] = await tx
      .select({ active: users.active })
      .from(users)
      .where(eq(users.id, found.userId))
      .for('update');
    if (!user?.active) return false;
    const [consumed] = await tx
      .delete(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.userId, found.userId),
          eq(passwordResetTokens.tokenHash, tokenHash),
          gt(passwordResetTokens.expiresAt, new Date()),
        ),
      )
      .returning({ userId: passwordResetTokens.userId });
    if (!consumed) return false;
    await tx.update(users).set({ passwordHash }).where(eq(users.id, found.userId));
    await tx.delete(authSessions).where(eq(authSessions.userId, found.userId));
    return true;
  });
}
