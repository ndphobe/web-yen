import { env } from 'node:process';

export function databaseConnectionString(): string {
  const url = env['DATABASE_URL'];
  if (!url) {
    throw new Error('Cần cấu hình DATABASE_URL. Xem .env.example.');
  }
  return url;
}
