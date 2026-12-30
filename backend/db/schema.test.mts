import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { Client } from 'pg';
import { databaseConnectionString } from './connection.mts';

async function inTransaction(run: (client: Client) => Promise<void>): Promise<void> {
  const client = new Client({
    connectionString: databaseConnectionString(),
    connectionTimeoutMillis: 5000,
  });
  try {
    await client.connect();
    await client.query('BEGIN');
    try {
      await run(client);
    } finally {
      await client.query('ROLLBACK');
    }
  } finally {
    await client.end();
  }
}

async function addProduct(client: Client): Promise<string> {
  const categoryId = randomUUID();
  const productId = randomUUID();
  await client.query(
    'INSERT INTO categories (id, slug, name, description) VALUES ($1, $1::uuid::text, $2, $2)',
    [categoryId, 'Test category'],
  );
  await client.query(
    `INSERT INTO products (id, category_id, slug, name, description, price_vnd, weight_grams)
     VALUES ($1, $2, $1::uuid::text, $3, $3, 400000, 10)`,
    [productId, categoryId, 'Product snapshot'],
  );
  return productId;
}

async function addOrder(client: Client, totalVnd: number): Promise<string> {
  const orderId = randomUUID();
  await client.query(
    `INSERT INTO orders (id, code, shipping_method_name, recipient_name, phone, province, district,
      ward, street_address, subtotal_vnd, discount_vnd, shipping_fee_vnd, total_vnd)
     VALUES ($1, $1::uuid::text, 'Test shipping', 'Test recipient', '0000000000', 'Test province',
      'Test district', 'Test ward', 'Test address', 400000, 40000, 25000, $2)`,
    [orderId, totalVnd],
  );
  return orderId;
}

test('inventory allows zero stock and rejects negative stock', () =>
  inTransaction(async (client) => {
    const productId = await addProduct(client);
    await client.query('INSERT INTO inventory (product_id, quantity) VALUES ($1, 0)', [productId]);
    await assert.rejects(
      client.query('UPDATE inventory SET quantity = -1 WHERE product_id = $1', [productId]),
      {
        code: '23514',
        constraint: 'inventory_quantity_nonnegative',
      },
    );
  }));

test('an incorrect order total is rejected by PostgreSQL', () =>
  inTransaction(async (client) => {
    await assert.rejects(addOrder(client, 400000), {
      code: '23514',
      constraint: 'orders_valid_totals',
    });
  }));

test('order items retain their snapshot and VietQR payments start pending', () =>
  inTransaction(async (client) => {
    const productId = await addProduct(client);
    const orderId = await addOrder(client, 385000);
    await client.query(
      `INSERT INTO order_items (order_id, product_id, product_name, weight_grams, unit_price_vnd, quantity)
     VALUES ($1, $2, 'Product snapshot', 10, 400000, 1)`,
      [orderId, productId],
    );
    await client.query('DELETE FROM products WHERE id = $1', [productId]);
    const items = await client.query(
      'SELECT product_id, product_name, unit_price_vnd FROM order_items WHERE order_id = $1',
      [orderId],
    );
    assert.deepEqual(items.rows, [
      { product_id: null, product_name: 'Product snapshot', unit_price_vnd: 400000 },
    ]);
    const payment = await client.query(
      'INSERT INTO payments (order_id, amount_vnd) VALUES ($1, 385000) RETURNING provider, status',
      [orderId],
    );
    assert.deepEqual(payment.rows, [{ provider: 'vietqr_manual', status: 'pending' }]);
  }));
