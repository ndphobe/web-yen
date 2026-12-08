import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { databaseConnectionString } from '../db/connection.mts';

function openDatabase() {
  return drizzle(
    new Pool({ connectionString: databaseConnectionString(), connectionTimeoutMillis: 5000 }),
  );
}

let database: ReturnType<typeof openDatabase> | undefined;
export function db() {
  return (database ??= openDatabase());
}
