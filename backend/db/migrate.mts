import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';
import { databaseConnectionString } from './connection.mts';

async function applyMigrations(): Promise<void> {
  const client = new Client({
    connectionString: databaseConnectionString(),
    connectionTimeoutMillis: 5000,
  });
  try {
    await client.connect();
    const db = drizzle(client);
    // A session lock prevents two deployments from applying the same migration concurrently.
    await db.execute(sql`SELECT pg_advisory_lock(891401325)`);
    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL('./migrations/', import.meta.url)),
    });
  } finally {
    await client.end();
  }
}

try {
  await applyMigrations();
  console.log('Đã áp dụng migrations PostgreSQL.');
} catch (error) {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  console.error(
    'Không thể chạy migration. Kiểm tra DATABASE_URL, máy chủ và quyền database.',
    code ?? '',
  );
  process.exitCode = 1;
}
