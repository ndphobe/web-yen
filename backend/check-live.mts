import { Client } from 'pg';
import { googleEnabled } from './auth/google.mts';
import { resetEnabled, resetMailTransport } from './auth/reset.mts';
import { configuredOrigin } from './auth/security.mts';
import { databaseConnectionString } from './db/connection.mts';
import { sepaySecret } from './shop/sepay-config.mts';
import { bankTransfer } from './shop/vietqr.mts';

function report(label: string, ready: boolean) {
  console.log(`${ready ? 'OK' : 'CẦN CẤU HÌNH'}  ${label}`);
  if (!ready) process.exitCode = 1;
}

async function checkDatabase() {
  let client: Client | undefined;
  try {
    client = new Client({
      connectionString: databaseConnectionString(),
      connectionTimeoutMillis: 5000,
      statement_timeout: 5000,
    });
    await client.connect();
    const {
      rows: [result],
    } = await client.query<{ available: boolean; shipping: boolean; admin: boolean }>(`
      SELECT EXISTS (
        SELECT 1 FROM products
        JOIN categories ON categories.id = products.category_id
        WHERE products.active AND categories.active
      ) AS available,
      (SELECT count(*) = 2 FROM shipping_methods WHERE active) AS shipping,
      EXISTS (SELECT 1 FROM users WHERE role = 'admin' AND active) AS admin
    `);
    report('PostgreSQL có schema và sản phẩm đang hiển thị', result?.available === true);
    report('Có phí giao hàng cho cả hai khu vực', result?.shipping === true);
    report('Có tài khoản quản trị đang bật', result?.admin === true);
  } catch {
    report('PostgreSQL có schema và sản phẩm đang hiển thị', false);
  } finally {
    await client?.end();
  }
}

async function checkMail() {
  const host = process.env['SMTP_HOST']?.trim().toLowerCase();
  const from = process.env['SMTP_FROM'] ?? '';
  if (
    !resetEnabled() ||
    !host ||
    ['localhost', '127.0.0.1', '::1', 'mailpit'].includes(host) ||
    /\.test(?:>|$)/i.test(from)
  ) {
    report('SMTP thật và kết nối có TLS', false);
    return;
  }
  const transport = resetMailTransport(true);
  try {
    await transport.verify();
    report('SMTP thật và kết nối có TLS', true);
  } catch {
    report('SMTP thật và kết nối có TLS', false);
  } finally {
    transport.close();
  }
}

const origin = configuredOrigin();
report(
  'APP_ORIGIN là HTTPS với tên miền triển khai',
  origin?.protocol === 'https:' &&
    !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname) &&
    !origin.hostname.endsWith('.test'),
);
report('Cấu hình Google OAuth', googleEnabled());
report('Cấu hình tài khoản nhận VietQR MB Bank', Boolean(bankTransfer()));
report('Khóa ký webhook SePay', Boolean(sepaySecret()));
await Promise.all([checkDatabase(), checkMail()]);
