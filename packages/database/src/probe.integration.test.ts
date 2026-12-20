import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createDatabase } from './probe';
import { migrateDatabase } from './migrate';
const base = process.env.TEST_DATABASE_URL;
if (!base)
  throw new Error(
    'TEST_DATABASE_URL must point to a dedicated local test server',
  );
const admin = new pg.Pool({ connectionString: base });
let name: string;
let ownerUrl: string;
let runtimeUrl: string;
let database: ReturnType<typeof createDatabase>;
beforeEach(async () => {
  name = 'kompass_test_' + randomUUID().replaceAll('-', '');
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  ownerUrl = url.toString();
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtimeUrl = url.toString();
  database = createDatabase(runtimeUrl);
});
afterEach(async () => {
  await database.close();
  await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
});
import { afterAll } from 'vitest';
afterAll(() => admin.end());
it('rejects a database missing the required migration', async () => {
  await expect(database.probe()).rejects.toThrow();
});
it('applies migrations, permits restricted readiness and safely replays', async () => {
  await migrateDatabase(ownerUrl);
  await expect(database.probe()).resolves.toBeUndefined();
  const before = await database.pool.query(
    'SELECT hash, created_at FROM drizzle.__drizzle_migrations',
  );
  expect(before.rows).toHaveLength(1);
  await migrateDatabase(ownerUrl);
  expect(
    (
      await database.pool.query(
        'SELECT hash, created_at FROM drizzle.__drizzle_migrations',
      )
    ).rows,
  ).toEqual(before.rows);
  await expect(
    database.pool.query('CREATE TABLE kompass.forbidden(id int)'),
  ).rejects.toThrow();
  await expect(
    database.pool.query('DELETE FROM drizzle.__drizzle_migrations'),
  ).rejects.toThrow();
});
it('rejects an unreachable database', async () => {
  const down = createDatabase(
    'postgres://invalid:invalid@127.0.0.1:1/unreachable',
  );
  try {
    await expect(down.probe()).rejects.toThrow();
  } finally {
    await down.close();
  }
});
