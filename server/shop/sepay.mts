import { createHmac, timingSafeEqual } from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { AuthError } from '../auth/security.mts';
import { confirmBankTransfer } from './payments.mts';
import { sepaySecret } from './sepay-config.mts';
import { bankTransfer } from './vietqr.mts';

const notification = z.object({
  id: z.number().int().positive(),
  gateway: z.string(),
  accountNumber: z.string(),
  transferType: z.enum(['in', 'out']),
  transferAmount: z.number().int().positive(),
  content: z.string(),
  code: z.string().nullish(),
});

function matchesSignature(secret: string, body: Buffer, timestamp: string, signature: string) {
  if (!/^\d{10}$/.test(timestamp) || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256', secret)
    .update(timestamp + '.')
    .update(body)
    .digest();
  return timingSafeEqual(Buffer.from(signature.slice(7), 'hex'), expected);
}

function findOrderCode(content: string, code?: string | null) {
  const codes = new Set<string>();
  for (const value of [content, code ?? '']) {
    for (const match of value.matchAll(/(?<![a-z0-9])TT-?(\d{8})-?([a-f0-9]{12})(?![a-z0-9])/gi)) {
      codes.add(`TT-${match[1]}-${match[2].toUpperCase()}`);
    }
  }
  return codes.size === 1 ? codes.values().next().value : undefined;
}

export const sepayRouter = express.Router();
sepayRouter.post(
  '/',
  express.raw({ type: 'application/json', limit: '16kb', inflate: false }),
  async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const secret = sepaySecret();
    const bank = bankTransfer();
    if (!secret || !bank) throw new AuthError(503, 'Webhook SePay chưa được cấu hình.');
    const body: unknown = req.body;
    if (!Buffer.isBuffer(body)) throw new AuthError(415, 'Webhook cần gửi JSON.');
    if (
      !matchesSignature(
        secret,
        body,
        req.get('x-sepay-timestamp') ?? '',
        req.get('x-sepay-signature') ?? '',
      )
    )
      throw new AuthError(401, 'Chữ ký SePay không hợp lệ hoặc đã hết hạn.');

    const event = notification.parse(JSON.parse(body.toString('utf8')));
    if (
      event.transferType === 'in' &&
      event.accountNumber === bank.accountNumber &&
      event.gateway.toLowerCase().replace(/\s/g, '') === 'mbbank'
    ) {
      const code = findOrderCode(event.content, event.code);
      if (code) await confirmBankTransfer(code, event.transferAmount, String(event.id));
    }
    return res.json({ success: true });
  },
);
