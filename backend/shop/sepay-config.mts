export function sepaySecret() {
  const secret = process.env['SEPAY_WEBHOOK_SECRET']?.trim();
  return secret && secret.length >= 32 ? secret : undefined;
}
