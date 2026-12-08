import { Client } from 'pg';
import { z } from 'zod';
import { databaseConnectionString } from '../../db/connection.mts';
import { emailInput, hashPassword, passwordInput } from './security.mts';

const settings = z
  .object({
    ADMIN_EMAIL: emailInput,
    ADMIN_PASSWORD: passwordInput,
    ADMIN_FULL_NAME: z.string().trim().min(2).max(100).default('Quản trị Thu Thủy'),
  })
  .safeParse(process.env);

if (!settings.success) {
  console.error('Cần ADMIN_EMAIL hợp lệ và ADMIN_PASSWORD dài 12–128 ký tự.');
  process.exitCode = 1;
} else {
  let client: Client | undefined;
  try {
    const { ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FULL_NAME } = settings.data;
    client = new Client({
      connectionString: databaseConnectionString(),
      connectionTimeoutMillis: 5000,
    });
    await client.connect();
    const result = await client.query(
      `INSERT INTO users (email, full_name, password_hash, role)
       VALUES ($1, $2, $3, 'admin') ON CONFLICT (email) DO NOTHING`,
      [ADMIN_EMAIL, ADMIN_FULL_NAME, await hashPassword(ADMIN_PASSWORD)],
    );
    if (result.rowCount === 1) {
      console.log('Đã tạo tài khoản quản trị.');
    } else {
      console.error('Email đã được sử dụng. Hãy chọn email mới cho tài khoản quản trị.');
      process.exitCode = 1;
    }
  } catch {
    console.error('Không thể tạo tài khoản quản trị. Kiểm tra database và migrations.');
    process.exitCode = 1;
  } finally {
    await client?.end();
  }
}
