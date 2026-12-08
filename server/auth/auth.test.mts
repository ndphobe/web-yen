import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { Client } from 'pg';
import { databaseConnectionString } from '../../db/connection.mts';

test('account, address, password recovery and admin routes', { timeout: 30000 }, async (t) => {
  const id = randomBytes(8).toString('hex');
  const customer = {
    email: `customer-${id}@example.test`,
    password: randomBytes(20).toString('hex'),
  };
  const admin = { email: `admin-${id}@example.test`, password: randomBytes(20).toString('hex') };
  const secondCustomer = {
    email: `second-${id}@example.test`,
    password: randomBytes(20).toString('hex'),
  };
  const db = new Client({
    connectionString: databaseConnectionString(),
    connectionTimeoutMillis: 5000,
  });
  await db.connect();
  t.after(async () => {
    try {
      await db.query('DELETE FROM users WHERE email = ANY($1)', [
        [customer.email, admin.email, secondCustomer.email],
      ]);
    } finally {
      await db.end();
    }
  });
  const env = {
    ...process.env,
    APP_ORIGIN: '',
    PORT: '0',
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: '1025',
    SMTP_SECURE: 'false',
    SMTP_FROM: 'Thu Thuy <no-reply@example.test>',
    SMTP_USER: '',
    SMTP_PASSWORD: '',
    GOOGLE_CLIENT_ID: 'integration-test',
    GOOGLE_CLIENT_SECRET: randomBytes(24).toString('hex'),
  };
  await promisify(execFile)(process.execPath, ['server/auth/create-admin.mts'], {
    env: { ...env, ADMIN_EMAIL: admin.email, ADMIN_PASSWORD: admin.password },
    timeout: 5000,
  });
  const server = spawn(process.execPath, ['dist/Web_yen/server/server.mjs'], {
    env,
    windowsHide: true,
  });
  t.after(async () => {
    if (server.exitCode === null) {
      const exited = once(server, 'exit');
      server.kill();
      await exited;
    }
  });
  const [output] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) });
  const origin = /http:\/\/localhost:\d+/.exec(output.toString())?.[0];
  assert.ok(origin, 'Expected the application to report its local URL');

  async function call(
    path: string,
    expectStatus: number,
    method = 'GET',
    data?: object,
    cookie?: string,
  ) {
    const headers = new Headers({ origin: origin! });
    if (cookie) headers.set('cookie', cookie);
    if (data) headers.set('content-type', 'application/json');
    const response = await fetch(origin + path, {
      headers,
      body: data ? JSON.stringify(data) : undefined,
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, expectStatus, `${method} ${path}`);
    return response;
  }

  function session(response: Response): string {
    const header = response.headers
      .getSetCookie()
      .find((value) => value.startsWith('web_yen_session='));
    assert.ok(header, 'Expected a session cookie');
    assert.ok(header.includes('HttpOnly') && header.includes('SameSite=Lax'));
    return header.split(';')[0];
  }

  assert.equal((await call('/admin', 302)).headers.get('location'), '/admin/dang-nhap');
  await call('/api/admin/access', 401);
  const signup = await call('/api/auth/register', 201, 'POST', {
    ...customer,
    fullName: 'Demo Customer',
  });
  let customerCookie = session(signup);
  const { id: customerId, role } = await signup.json();
  assert.equal(role, 'customer');
  const stored = await db.query('SELECT password_hash FROM users WHERE id = $1', [customerId]);
  assert.ok(stored.rows[0].password_hash.startsWith('scrypt-v1:'));
  await call('/api/auth/login', 401, 'POST', {
    ...customer,
    password: randomBytes(20).toString('hex'),
  });
  await call('/api/auth/admin-login', 403, 'POST', customer);
  await call('/api/admin/access', 403, 'GET', undefined, customerCookie);
  await call(
    '/api/account/profile',
    200,
    'PATCH',
    { fullName: 'Updated Customer', phone: '0901234567' },
    customerCookie,
  );

  const address = {
    recipientName: 'Demo Customer',
    phone: '0901234567',
    province: 'Test City',
    district: 'Test District',
    ward: 'Test Ward',
    streetAddress: '1 Test Street',
  };
  const { id: addressId } = await (
    await call('/api/account/addresses', 201, 'POST', address, customerCookie)
  ).json();
  const addressPath = `/api/account/addresses/${addressId}`;
  const anotherCookie = session(
    await call('/api/auth/register', 201, 'POST', {
      ...secondCustomer,
      fullName: 'Another Customer',
    }),
  );
  assert.deepEqual(
    await (await call('/api/account/addresses', 200, 'GET', undefined, anotherCookie)).json(),
    [],
  );
  await call(addressPath, 404, 'PATCH', address, anotherCookie);
  await call(
    addressPath,
    200,
    'PATCH',
    { ...address, streetAddress: '2 Test Street' },
    customerCookie,
  );
  await call(addressPath, 204, 'DELETE', undefined, customerCookie);

  await call('/api/auth/forgot-password', 202, 'POST', { email: customer.email });
  const mailbox =
    'http://127.0.0.1:8025/view/latest.txt?query=' + encodeURIComponent(`to:${customer.email}`);
  let token = '';
  for (let i = 0; i < 25 && !token; i++) {
    const mail = await fetch(mailbox, { signal: AbortSignal.timeout(3000) });
    if (mail.ok) token = /#token=([A-Za-z0-9_-]{43})/.exec(await mail.text())?.[1] ?? '';
    else await mail.body?.cancel();
    if (!token) await delay(200);
  }
  assert.ok(token, 'Expected a password recovery link through local Mailpit');
  const replacement = randomBytes(20).toString('hex');
  await call('/api/auth/reset-password', 204, 'POST', { token, password: replacement });
  await call('/api/auth/reset-password', 400, 'POST', { token, password: replacement });
  assert.equal(
    await (await call('/api/auth/me', 200, 'GET', undefined, customerCookie)).json(),
    null,
  );
  await call('/api/auth/login', 401, 'POST', customer);
  customerCookie = session(
    await call('/api/auth/login', 200, 'POST', { email: customer.email, password: replacement }),
  );
  await call('/api/auth/logout', 204, 'POST', {}, customerCookie);
  assert.equal(
    await (await call('/api/auth/me', 200, 'GET', undefined, customerCookie)).json(),
    null,
  );

  const adminCookie = session(await call('/api/auth/admin-login', 200, 'POST', admin));
  await call('/api/admin/access', 200, 'GET', undefined, adminCookie);
  await call('/admin', 200, 'GET', undefined, adminCookie);

  const google = await call('/api/auth/google', 302);
  const consent = new URL(google.headers.get('location')!);
  assert.equal(consent.hostname, 'accounts.google.com');
  assert.equal(consent.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(consent.searchParams.get('nonce'));
  assert.equal(consent.searchParams.get('redirect_uri'), `${origin}/api/auth/google/callback`);
});
