import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './backend/db/schema.mts',
  out: './backend/db/migrations',
  strict: true,
});
