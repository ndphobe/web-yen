import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { Client } from 'pg';
import type {
  AdminCategory,
  AdminDashboard,
  AdminPage,
  AdminProduct,
  AdminUser,
} from '../../shared/admin.mts';
import type { DiscountView } from '../../shared/discounts.mts';
import { databaseConnectionString } from '../db/connection.mts';
import type {
  CartView,
  CheckoutQuote,
  OrderView,
  PaymentReview,
  PlaceOrder,
} from '../../shared/shop.mts';

function browser(origin: string) {
  const cookies = new Map<string, string>();
  async function call(path: string, method = 'GET', data?: object) {
    const headers = new Headers({ origin, cookie: [...cookies.values()].join('; ') });
    if (data) headers.set('content-type', 'application/json');
    const response = await fetch(origin + path, {
      headers,
      method,
      body: data ? JSON.stringify(data) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';');
      cookies.set(pair.slice(0, pair.indexOf('=')), pair);
    }
    return response;
  }
  return {
    call,
    async expect<T>(path: string, status: number, method = 'GET', data?: object): Promise<T> {
      const response = await call(path, method, data);
      const body: unknown = await response.json();
      assert.equal(response.status, status, `${method} ${path}`);
      return body as T;
    },
  };
}

const address = {
  recipientName: 'Khách kiểm thử',
  phone: '0900000000',
  email: '',
  province: 'TP. Hồ Chí Minh',
  district: 'Quận mẫu',
  ward: 'Phường mẫu',
  streetAddress: '01 Đường mẫu',
  note: '',
};
const item = { slug: 'yen-kiem-thu', quantity: 3 };
const scarce = { slug: 'yen-ton-mot', quantity: 1 };

test(
  'cart, checkout, payments and discount limits against PostgreSQL',
  { timeout: 40000 },
  async () => {
    const databaseName = 'web_yen_shop_test_' + randomBytes(10).toString('hex');
    const admin = new Client({
      connectionString: databaseConnectionString(),
      connectionTimeoutMillis: 5000,
    });
    await admin.connect();
    let created = false;
    let db: Client | undefined;
    let server: ReturnType<typeof spawn> | undefined;
    try {
      await admin.query(`CREATE DATABASE ${databaseName}`);
      created = true;
      const dbUrl = new URL(databaseConnectionString());
      dbUrl.pathname = '/' + databaseName;
      const env = {
        ...process.env,
        DATABASE_URL: dbUrl.href,
        APP_ORIGIN: '',
        PORT: '0',
        VIETQR_ACCOUNT_NUMBER: '0000000123',
        VIETQR_ACCOUNT_NAME: 'TAI KHOAN KIEM THU',
        SEPAY_WEBHOOK_SECRET: randomBytes(32).toString('hex'),
      };
      await promisify(execFile)(process.execPath, ['backend/db/migrate.mts'], {
        env,
        timeout: 8000,
      });
      db = new Client({ connectionString: dbUrl.href, connectionTimeoutMillis: 5000 });
      await db.connect();
      await db.query(`
      INSERT INTO categories (slug, name, description) VALUES ('thu-nghiem', 'Demo', 'Demo');
      INSERT INTO products (category_id, slug, name, description, price_vnd, weight_grams)
        SELECT id, 'yen-kiem-thu', 'Yến kiểm thử', 'Demo', 100000, 10 FROM categories;
      INSERT INTO products (category_id, slug, name, description, price_vnd, weight_grams)
        SELECT id, 'yen-ton-mot', 'Yến còn một', 'Demo', 220000, 25 FROM categories;
      INSERT INTO inventory (product_id, quantity)
        SELECT id, CASE WHEN slug = 'yen-ton-mot' THEN 1 ELSE 8 END FROM products;
      INSERT INTO shipping_methods (scope, name, fee_vnd) VALUES
        ('ho_chi_minh_city', 'Nội thành', 25000), ('nationwide', 'Toàn quốc', 40000);
    `);
      server = spawn(process.execPath, ['dist/Web_yen/server/server.mjs'], {
        env,
        windowsHide: true,
      });
      assert.ok(server.stdout);
      const [output] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(8000) });
      const origin = /http:\/\/localhost:\d+/.exec(output.toString())?.[0];
      assert.ok(origin);
      const customer = browser(origin);
      const visitor = browser(origin);
      await customer.expect('/api/shop/cart', 400, 'POST', { ...item, unitPriceVnd: 1 });
      await customer.expect('/api/shop/cart', 400, 'POST', { ...item, quantity: 0 });
      assert.equal(
        (await customer.expect<CartView>('/api/shop/cart', 200, 'POST', { ...item, quantity: 2 }))
          .subtotalVnd,
        200000,
      );
      assert.equal(
        (
          await customer.expect<CartView>(`/api/shop/cart/${item.slug}`, 200, 'PATCH', {
            quantity: 1,
          })
        ).subtotalVnd,
        100000,
      );
      assert.equal(
        (await customer.expect<CartView>(`/api/shop/cart/${item.slug}`, 200, 'DELETE')).items
          .length,
        0,
      );
      assert.equal(
        (await customer.expect<CartView>('/api/shop/cart', 200, 'POST', item)).subtotalVnd,
        300000,
      );
      const guestQuote = await customer.expect<CheckoutQuote>('/api/shop/quote', 200, 'POST', {
        province: address.province,
        item: { ...item, quantity: 1 },
      });
      assert.equal(guestQuote.totalVnd, 125000);
      const guestOrder = await customer.expect<{ code: string }>('/api/shop/orders', 201, 'POST', {
        ...address,
        phone: '+84900000000',
        item: { ...item, quantity: 1 },
        checkoutKey: randomUUID(),
        quoteId: guestQuote.quoteId,
      });
      const guestDetails = await customer.expect<OrderView>(
        `/api/shop/orders/${guestOrder.code}`,
        200,
      );
      assert.equal(guestDetails.recipient.phone, '+84900000000');
      assert.equal(guestDetails.recipient.email, null);
      await visitor.expect(`/api/shop/orders/${guestOrder.code}`, 404);
      assert.equal((await customer.expect<CartView>('/api/shop/cart', 200)).items[0].quantity, 3);

      const credentials = {
        email: 'checkout-test@example.test',
        password: randomBytes(20).toString('hex'),
      };
      await customer.expect('/api/auth/register', 201, 'POST', {
        ...credentials,
        fullName: address.recipientName,
      });
      assert.equal((await customer.expect<CartView>('/api/shop/cart', 200)).subtotalVnd, 300000);
      const destination = { ...address, province: 'Đà Nẵng' };
      const initial = await customer.expect<CheckoutQuote>('/api/shop/quote', 200, 'POST', {
        province: destination.province,
      });
      assert.equal(initial.totalVnd, 340000);
      const checkout: PlaceOrder = {
        ...destination,
        quoteId: initial.quoteId,
        checkoutKey: randomUUID(),
      };
      await customer.expect('/api/shop/orders', 400, 'POST', { ...checkout, totalVnd: 1 });
      for (const invalid of [
        { phone: '1900000000' },
        { phone: '090000000' },
        { phone: '09000000000' },
        { phone: '+84090000000' },
        { email: 'khach@example' },
        { recipientName: ' ' },
        { district: '' },
        { ward: ' ' },
        { streetAddress: '1' },
        { note: 'a'.repeat(501) },
      ]) {
        await customer.expect('/api/shop/orders', 400, 'POST', { ...checkout, ...invalid });
      }
      await db.query('UPDATE products SET price_vnd = 110000 WHERE slug = $1', [item.slug]);
      await customer.expect('/api/shop/orders', 409, 'POST', checkout);
      assert.equal((await customer.expect<CartView>('/api/shop/cart', 200)).items[0].quantity, 3);
      const revised = await customer.expect<CheckoutQuote>('/api/shop/quote', 200, 'POST', {
        province: destination.province,
      });
      const confirmed = { ...checkout, email: credentials.email, quoteId: revised.quoteId };
      const responses = await Promise.all([
        customer.call('/api/shop/orders', 'POST', confirmed),
        customer.call('/api/shop/orders', 'POST', confirmed),
      ]);
      assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 201]);
      const [order, replay] = await Promise.all(responses.map((response) => response.json()));
      assert.equal(order.code, replay.code);
      assert.match(order.code, /^TT-\d{8}-[0-9A-F]{12}$/);
      const saved = await customer.expect<OrderView>(`/api/shop/orders/${order.code}`, 200);
      assert.equal(saved.totalVnd, 370000);
      assert.equal(saved.recipient.province, destination.province);
      assert.equal(saved.recipient.email, credentials.email);
      assert.equal(saved.items[0].unitPriceVnd, 110000);
      assert.equal(saved.status, 'awaiting_payment');
      assert.equal(saved.history[0].status, 'awaiting_payment');
      assert.equal((await customer.expect<CartView>('/api/shop/cart', 200)).items.length, 0);
      assert.equal((await customer.expect<unknown[]>('/api/shop/orders', 200)).length, 2);
      const anotherSession = browser(origin);
      await anotherSession.expect('/api/auth/login', 200, 'POST', credentials);
      await anotherSession.expect(`/api/shop/orders/${order.code}`, 200);
      await anotherSession.expect(`/api/shop/orders/${guestOrder.code}`, 404);
      const invoice = await customer.call(`/don-hang/${order.code}/hoa-don`);
      assert.equal(invoice.status, 200);
      assert.equal(invoice.headers.get('x-robots-tag'), 'noindex');

      const contest = await Promise.all(
        [visitor, browser(origin)].map(async (guest) => {
          const quote = await guest.expect<CheckoutQuote>('/api/shop/quote', 200, 'POST', {
            province: address.province,
            item: scarce,
          });
          return { guest, quote };
        }),
      );
      const purchases = await Promise.all(
        contest.map(({ guest, quote }) =>
          guest.call('/api/shop/orders', 'POST', {
            ...address,
            quoteId: quote.quoteId,
            checkoutKey: randomUUID(),
            item: scarce,
          }),
        ),
      );
      assert.deepEqual(purchases.map(({ status }) => status).sort(), [201, 409]);
      const stock = await db.query(
        'SELECT slug, quantity FROM inventory JOIN products ON products.id = inventory.product_id ORDER BY slug',
      );
      assert.deepEqual(stock.rows, [
        { slug: item.slug, quantity: 4 },
        { slug: scarce.slug, quantity: 0 },
      ]);
      const payments = await db.query(
        'SELECT status, amount_vnd FROM payments ORDER BY amount_vnd',
      );
      assert.deepEqual(
        payments.rows,
        [125000, 245000, 370000].map((amount_vnd) => ({ status: 'pending', amount_vnd })),
      );

      const guestPath = `/api/shop/orders/${guestOrder.code}`;
      const accountPath = `/api/shop/orders/${order.code}`;
      const adminPath = '/api/admin/payments';
      assert.equal(saved.bankTransfer?.accountNumber, env.VIETQR_ACCOUNT_NUMBER);
      await visitor.expect(`${guestPath}/vietqr.png`, 404);
      const qr = await customer.call(`${guestPath}/vietqr.png`);
      assert.equal(qr.status, 200);
      assert.equal(qr.headers.get('content-type'), 'image/png');
      assert.equal(qr.headers.get('cache-control'), 'no-store');
      assert.equal(
        Buffer.from(await qr.arrayBuffer())
          .subarray(1, 4)
          .toString('ascii'),
        'PNG',
      );
      await visitor.expect(`${guestPath}/payment-report`, 404, 'POST', {});
      await customer.expect(adminPath, 403);
      await visitor.expect(adminPath, 401);
      await customer.expect(`${adminPath}/${guestOrder.code}`, 403, 'PATCH', {
        decision: 'confirm',
      });

      const staff = browser(origin);
      const staffCredentials = { ...credentials, email: 'review-test@example.test' };
      await staff.expect('/api/auth/register', 201, 'POST', {
        ...staffCredentials,
        fullName: 'Quản trị viên kiểm thử',
      });
      await db.query("UPDATE users SET role = 'admin' WHERE email = $1", [staffCredentials.email]);
      await staff.expect(`${adminPath}/${guestOrder.code}`, 409, 'PATCH', { decision: 'confirm' });
      const reports = await Promise.all([
        customer.expect<OrderView>(`${guestPath}/payment-report`, 200, 'POST', {}),
        customer.expect<OrderView>(`${guestPath}/payment-report`, 200, 'POST', {}),
      ]);
      for (const reported of reports) {
        assert.equal(reported.status, 'awaiting_confirmation');
        assert.equal(reported.bankTransfer, null);
        assert.equal(reported.history.length, 2);
      }
      await customer.expect(`${guestPath}/vietqr.png`, 404);
      await anotherSession.expect(`${accountPath}/payment-report`, 200, 'POST', {});
      assert.deepEqual(
        (await staff.expect<PaymentReview[]>(adminPath, 200)).map(({ code, totalVnd }) => [
          code,
          totalVnd,
        ]),
        [
          [guestOrder.code, 125000],
          [order.code, 370000],
        ],
      );
      const decisions = await Promise.all([
        staff.call(`${adminPath}/${guestOrder.code}`, 'PATCH', { decision: 'confirm' }),
        staff.call(`${adminPath}/${guestOrder.code}`, 'PATCH', { decision: 'confirm' }),
      ]);
      assert.deepEqual(
        decisions.map(({ status }) => status),
        [200, 200],
      );
      await staff.expect(`${adminPath}/${guestOrder.code}`, 409, 'PATCH', { decision: 'reject' });
      await staff.expect(`${adminPath}/${order.code}`, 200, 'PATCH', { decision: 'reject' });
      assert.deepEqual(await staff.expect(adminPath, 200), []);
      assert.deepEqual(
        (await customer.expect<OrderView>(guestPath, 200)).history.map(({ status }) => status),
        ['awaiting_payment', 'awaiting_confirmation', 'paid'],
      );
      assert.equal(
        (await anotherSession.expect<OrderView>(accountPath, 200)).status,
        'payment_rejected',
      );
      const audit = await db.query(
        'SELECT action FROM admin_audit_logs WHERE actor_id IS NOT NULL ORDER BY action',
      );
      assert.deepEqual(audit.rows, [{ action: 'payment.confirm' }, { action: 'payment.reject' }]);

      const winnerIndex = purchases.findIndex(({ status }) => status === 201);
      const { code: automaticCode } = (await purchases[winnerIndex].json()) as { code: string };
      const winner = contest[winnerIndex].guest;
      const automaticPath = `/api/shop/orders/${automaticCode}`;
      const event = {
        id: 12345,
        gateway: 'MBBank',
        accountNumber: env.VIETQR_ACCOUNT_NUMBER,
        transferType: 'in',
        transferAmount: 245000,
        content: `CHUYEN KHOAN ${automaticCode.replaceAll('-', '')} CAM ON`,
        code: null,
      };
      async function notify(
        data: typeof event,
        { secondsAgo = 0, secret = env.SEPAY_WEBHOOK_SECRET } = {},
      ) {
        const body = JSON.stringify(data, null, 2);
        const time = String(Math.floor(Date.now() / 1000) - secondsAgo);
        const signature = createHmac('sha256', secret).update(`${time}.${body}`).digest('hex');
        return fetch(origin + '/api/webhooks/sepay', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-sepay-timestamp': time,
            'x-sepay-signature': 'sha256=' + signature,
          },
          body,
          signal: AbortSignal.timeout(5000),
        });
      }
      assert.equal((await notify(event, { secret: 'incorrect' })).status, 401);
      assert.equal((await notify(event, { secondsAgo: 301 })).status, 401);
      for (const invalid of [
        { transferAmount: 244999 },
        { transferAmount: 245001 },
        { transferType: 'out' },
        { gateway: 'Other Bank' },
        { accountNumber: '999999' },
        { content: 'No order code' },
        { content: `${automaticCode} ${guestOrder.code}` },
      ]) {
        const response = await notify({ ...event, ...invalid });
        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), { success: true });
      }
      assert.equal((await winner.expect<OrderView>(automaticPath, 200)).status, 'awaiting_payment');
      const deliveries = await Promise.all([notify(event), notify(event)]);
      assert.deepEqual(
        deliveries.map(({ status }) => status),
        [200, 200],
      );
      assert.deepEqual(
        (await winner.expect<OrderView>(automaticPath, 200)).history.map(({ status }) => status),
        ['awaiting_payment', 'paid'],
      );

      const additional = await Promise.all(
        [browser(origin), browser(origin)].map(async (guest) => {
          const purchase = { ...item, quantity: 1 };
          const { quoteId, totalVnd } = await guest.expect<CheckoutQuote>(
            '/api/shop/quote',
            200,
            'POST',
            {
              province: address.province,
              item: purchase,
            },
          );
          const { code } = await guest.expect<{ code: string }>('/api/shop/orders', 201, 'POST', {
            ...address,
            quoteId,
            checkoutKey: randomUUID(),
            item: purchase,
          });
          return { guest, code, totalVnd, path: `/api/shop/orders/${code}` };
        }),
      );
      const [reported, untouched] = additional;
      await reported.guest.expect(`${reported.path}/payment-report`, 200, 'POST', {});
      const regularTransfer = {
        ...event,
        id: 12346,
        content: reported.code,
        transferAmount: reported.totalVnd,
      };
      assert.equal((await notify(regularTransfer)).status, 200);
      assert.equal((await notify({ ...regularTransfer, content: untouched.code })).status, 200);
      assert.equal((await reported.guest.expect<OrderView>(reported.path, 200)).status, 'paid');
      assert.equal(
        (await untouched.guest.expect<OrderView>(untouched.path, 200)).status,
        'awaiting_payment',
      );
      const recorded = await db.query(
        "SELECT status, external_reference FROM payments WHERE provider = 'sepay' ORDER BY external_reference",
      );
      assert.deepEqual(
        recorded.rows,
        ['12345', '12346'].map((external_reference) => ({
          status: 'confirmed',
          external_reference,
        })),
      );

      const discountsPath = '/api/admin/discounts';
      const start = Date.now();
      const rules = {
        code: ' demo10 ',
        kind: 'percent',
        value: 10,
        minimumSubtotalVnd: 100000,
        usageLimit: 1,
        startsAt: new Date(start - 60000).toISOString(),
        endsAt: new Date(start + 60000).toISOString(),
        active: true,
      };
      await customer.expect(discountsPath, 403);
      await customer.expect(discountsPath, 403, 'POST', rules);
      await staff.expect(discountsPath, 400, 'POST', { ...rules, value: 101 });
      await staff.expect(discountsPath, 400, 'POST', { ...rules, endsAt: rules.startsAt });
      const offer = await staff.expect<DiscountView>(discountsPath, 201, 'POST', rules);
      assert.equal(offer.code, 'DEMO10');
      await staff.expect(discountsPath, 409, 'POST', rules);
      await db.query('UPDATE inventory SET quantity = 6');
      const first = { ...item, quantity: 1 };
      const args = { province: address.province, item: first };
      for (const [code, changes] of [
        ['INACTIVE', { active: false }],
        ['FUTURE', { startsAt: new Date(start + 30000).toISOString() }],
        [
          'EXPIRED',
          {
            startsAt: new Date(start - 300000).toISOString(),
            endsAt: new Date(start - 1000).toISOString(),
          },
        ],
        ['MINIMUM', { minimumSubtotalVnd: 999999 }],
      ] as const) {
        await staff.expect(discountsPath, 201, 'POST', { ...rules, ...changes, code });
        await customer.expect('/api/shop/quote', 409, 'POST', { ...args, discountCode: code });
      }
      await customer.expect('/api/shop/quote', 409, 'POST', { ...args, discountCode: 'UNKNOWN' });
      const fixed = await staff.expect<DiscountView>(discountsPath, 201, 'POST', {
        ...rules,
        code: 'FIXED',
        kind: 'fixed',
        value: 999999,
        usageLimit: null,
      });
      const fixedQuote = await customer.expect<CheckoutQuote>('/api/shop/quote', 200, 'POST', {
        ...args,
        discountCode: fixed.code,
      });
      assert.deepEqual([fixedQuote.discountVnd, fixedQuote.totalVnd], [110000, 25000]);

      const discountPath = discountsPath + '/' + offer.id;
      const original = await customer.expect<CheckoutQuote>('/api/shop/quote', 200, 'POST', {
        ...args,
        discountCode: 'demo10',
      });
      assert.deepEqual(
        [original.discountCode, original.discountVnd, original.totalVnd],
        ['DEMO10', 11000, 124000],
      );
      await staff.expect(discountPath, 200, 'PUT', { ...rules, value: 20 });
      await customer.expect('/api/shop/orders', 409, 'POST', {
        ...address,
        item: first,
        quoteId: original.quoteId,
        discountCode: offer.code,
        checkoutKey: randomUUID(),
      });
      const rivals = await Promise.all(
        [first, scarce].map(async (product) => {
          const guest = browser(origin);
          const preview = await guest.expect<CheckoutQuote>('/api/shop/quote', 200, 'POST', {
            ...args,
            item: product,
            discountCode: offer.code,
          });
          return {
            guest,
            preview,
            checkout: {
              ...address,
              item: product,
              quoteId: preview.quoteId,
              discountCode: offer.code,
              checkoutKey: randomUUID(),
            },
          };
        }),
      );
      const placements = await Promise.all(
        rivals.map(({ guest, checkout }) => guest.call('/api/shop/orders', 'POST', checkout)),
      );
      assert.deepEqual(placements.map(({ status }) => status).sort(), [201, 409]);
      const discountedIndex = placements.findIndex(({ status }) => status === 201);
      const { code: discountedOrder } = (await placements[discountedIndex].json()) as {
        code: string;
      };
      const { guest, checkout: discountedCheckout, preview } = rivals[discountedIndex];
      assert.equal(
        (await guest.expect<{ code: string }>('/api/shop/orders', 200, 'POST', discountedCheckout))
          .code,
        discountedOrder,
      );
      const receipt = await guest.expect<OrderView>('/api/shop/orders/' + discountedOrder, 200);
      assert.deepEqual(
        [receipt.discountCode, receipt.discountVnd, receipt.totalVnd],
        [offer.code, preview.discountVnd, preview.totalVnd],
      );
      assert.equal(
        (await staff.expect<DiscountView[]>(discountsPath, 200)).find(({ id }) => id === offer.id)
          ?.uses,
        1,
      );
      assert.equal((await staff.call(discountPath, 'DELETE')).status, 204);
      assert.equal(
        (await guest.expect<OrderView>('/api/shop/orders/' + discountedOrder, 200)).discountCode,
        offer.code,
      );
      await db.query("UPDATE shipping_methods SET fee_vnd = 0 WHERE scope = 'ho_chi_minh_city'");
      const zeroQuote = await customer.expect<CheckoutQuote>('/api/shop/quote', 200, 'POST', {
        ...args,
        discountCode: fixed.code,
      });
      assert.equal(zeroQuote.totalVnd, 0);
      const freeOrder = await customer.expect<{ code: string }>('/api/shop/orders', 201, 'POST', {
        ...address,
        item: first,
        quoteId: zeroQuote.quoteId,
        discountCode: fixed.code,
        checkoutKey: randomUUID(),
      });
      const free = await customer.expect<OrderView>('/api/shop/orders/' + freeOrder.code, 200);
      assert.equal(free.status, 'paid');
      assert.equal(free.bankTransfer, null);

      const adminRoot = '/api/admin';
      await visitor.expect(adminRoot + '/overview', 401);
      await customer.expect(adminRoot + '/products', 403);
      await customer.expect(adminRoot + '/orders/' + automaticCode, 403);
      const categoryInput = {
        name: 'Danh mục admin',
        slug: 'admin-thu-nghiem',
        description: 'Kiểm thử danh mục',
        active: true,
      };
      const category = await staff.expect<AdminCategory>(
        adminRoot + '/categories',
        201,
        'POST',
        categoryInput,
      );
      await staff.expect(adminRoot + '/categories', 409, 'POST', categoryInput);
      const productInput = {
        name: 'Yến admin kiểm thử',
        slug: 'yen-admin',
        description: 'Kiểm thử sản phẩm',
        active: true,
        featured: false,
        categoryId: category.id,
        priceVnd: 92000,
        weightGrams: 70,
        images: [{ url: '/images/storefront/yen-chung-san.webp', alt: 'Ảnh yến' }],
      };
      await staff.expect(adminRoot + '/products', 400, 'POST', {
        ...productInput,
        images: [{ url: 'http://example.test/unsafe', alt: 'Ảnh' }],
      });
      const product = await staff.expect<{ id: string }>(
        adminRoot + '/products',
        201,
        'POST',
        productInput,
      );
      const productPath = adminRoot + '/products/' + product.id;
      const categoryPath = adminRoot + '/categories/' + category.id;
      assert.ok(
        (await (await visitor.call('/sitemap.xml')).text()).includes('/san-pham/yen-admin</loc>'),
      );
      await staff.expect(categoryPath, 409, 'DELETE');
      await staff.expect(productPath, 200, 'PUT', { ...productInput, priceVnd: 96000 });
      const listed = (
        await staff.expect<AdminPage<AdminProduct>>(adminRoot + '/products?q=yen-admin', 200)
      ).entries[0];
      assert.deepEqual(
        [listed.priceVnd, listed.quantity, listed.images[0]],
        [96000, 0, productInput.images[0]],
      );
      await staff.expect(productPath + '/inventory', 200, 'PATCH', {
        expectedQuantity: 0,
        quantity: 2,
      });
      await staff.expect(productPath + '/inventory', 409, 'PATCH', {
        expectedQuantity: 0,
        quantity: 9,
      });
      const cancellableBuyer = browser(origin);
      const adminItem = { slug: productInput.slug, quantity: 1 };
      const { quoteId: adminQuoteId } = await cancellableBuyer.expect<CheckoutQuote>(
        '/api/shop/quote',
        200,
        'POST',
        { province: address.province, item: adminItem },
      );
      const { code: cancellableCode } = await cancellableBuyer.expect<{ code: string }>(
        '/api/shop/orders',
        201,
        'POST',
        {
          ...address,
          item: adminItem,
          quoteId: adminQuoteId,
          checkoutKey: randomUUID(),
        },
      );
      const cancellablePath = adminRoot + '/orders/' + cancellableCode;
      const paidPath = adminRoot + '/orders/' + automaticCode;
      const detail = await staff.expect<OrderView>(cancellablePath, 200);
      assert.equal(detail.recipient.phone, address.phone);
      await staff.expect(cancellablePath, 409, 'PATCH', { status: 'paid' });
      const cancels = await Promise.all(
        [1, 2].map(() => staff.call(cancellablePath, 'PATCH', { status: 'cancelled' })),
      );
      assert.deepEqual(
        cancels.map(({ status }) => status),
        [200, 200],
      );
      assert.equal(
        (await staff.expect<AdminPage<AdminProduct>>(adminRoot + '/products?q=yen-admin', 200))
          .entries[0].quantity,
        2,
      );
      const cancelled = await cancellableBuyer.expect<OrderView>(
        '/api/shop/orders/' + cancellableCode,
        200,
      );
      assert.deepEqual(
        cancelled.history.map(({ status }) => status),
        ['awaiting_payment', 'cancelled'],
      );
      await staff.expect(paidPath, 409, 'PATCH', { status: 'cancelled' });
      await staff.expect(paidPath, 409, 'PATCH', { status: 'shipping' });
      for (const status of ['preparing', 'shipping', 'delivered']) {
        assert.equal(
          (await staff.expect<OrderView>(paidPath, 200, 'PATCH', { status })).status,
          status,
        );
      }
      assert.equal((await staff.call(productPath, 'DELETE')).status, 204);
      assert.ok(
        !(await (await visitor.call('/sitemap.xml')).text()).includes('/san-pham/yen-admin</loc>'),
      );
      await cancellableBuyer.expect('/api/shop/quote', 409, 'POST', {
        province: address.province,
        item: adminItem,
      });
      const accounts = await staff.expect<AdminPage<AdminUser>>(
        adminRoot + '/users?q=' + encodeURIComponent(credentials.email),
        200,
      );
      assert.equal(accounts.entries.length, 1);
      const customerPath = adminRoot + '/users/' + accounts.entries[0].id;
      await staff.expect(customerPath, 200, 'PATCH', { active: false });
      assert.equal(await anotherSession.expect('/api/auth/me', 200), null);
      await staff.expect(customerPath, 200, 'PATCH', { active: true });
      assert.equal(await anotherSession.expect('/api/auth/me', 200), null);
      const dashboard = await staff.expect<AdminDashboard>(adminRoot + '/overview', 200);
      assert.ok(BigInt(dashboard.paidRevenueVnd) >= 245000n);
      assert.ok(dashboard.audit.some(({ action }) => action === 'order.delivered'));
      const shippingPath = adminRoot + '/shipping/ho_chi_minh_city';
      const shipping = { name: 'Giao TP.HCM mới', feeVnd: 32000, active: true };
      await visitor.expect(shippingPath, 401, 'PUT', shipping);
      assert.equal((await staff.call(shippingPath, 'PUT', shipping)).status, 204);
      const shippingQuote = await browser(origin).expect<CheckoutQuote>(
        '/api/shop/quote',
        200,
        'POST',
        {
          province: address.province,
          item: first,
        },
      );
      assert.equal(shippingQuote.shippingFeeVnd, 32000);
    } finally {
      try {
        if (server && server.exitCode === null) {
          const exited = once(server, 'exit');
          server.kill();
          await exited;
        }
        await db?.end();
        if (created) await admin.query(`DROP DATABASE ${databaseName}`);
      } finally {
        await admin.end();
      }
    }
  },
);
