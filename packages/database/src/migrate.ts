import { mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { fileURLToPath } from 'node:url';

export async function migrateDatabase(
  url: string,
  options?: { migrationsFolder: string },
): Promise<void> {
  const migrationsFolder =
    options?.migrationsFolder ??
    fileURLToPath(new URL('../migrations', import.meta.url));
  let snapshot: string | undefined;
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: 5000,
  });
  try {
    await client.connect();
    await client.query("SET lock_timeout = '10s'");
    // Dedicated session: every runner takes this database-local lock before reading history.
    // Closing the connection releases it even after a failed migration.
    await client.query('SELECT pg_advisory_lock(1263497296, 1)');
    snapshot = await mkdtemp(join(tmpdir(), 'kompass-migration-'));
    await cp(migrationsFolder, snapshot, { recursive: true });
    const migrations = readMigrationFiles({ migrationsFolder: snapshot });
    for (const [index, migration] of migrations.entries()) {
      if (
        !Number.isSafeInteger(migration.folderMillis) ||
        migration.folderMillis < 0 ||
        (index > 0 &&
          migration.folderMillis <= migrations[index - 1]!.folderMillis)
      )
        throw new Error(
          'Migration order must use strictly increasing safe integer timestamps',
        );
    }
    const existing = await client.query<{ journal: string | null }>(
      "SELECT to_regclass('drizzle.__drizzle_migrations') AS journal",
    );
    if (existing.rows[0]?.journal) {
      const applied = await client.query<{ hash: string; created_at: string }>(
        'SELECT hash, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at, id',
      );
      for (const [index, row] of applied.rows.entries()) {
        const expected = migrations[index];
        if (
          !expected ||
          String(expected.folderMillis) !== String(row.created_at) ||
          expected.hash !== row.hash
        )
          throw new Error('Migration history does not match committed files');
      }
    }
    await migrate(drizzle(client), { migrationsFolder: snapshot });
  } finally {
    try {
      await client.end();
    } finally {
      if (snapshot) await rm(snapshot, { recursive: true, force: true });
    }
  }
}
