import { inspect, assertPreserved } from '../beta/guard';
import { migrateDatabase } from '../../packages/database/src/migrate';
import pg from 'pg';

async function verify() {
  const original = process.env.MIGRATION_DATABASE_URL;
  const name = process.env.REHEARSAL_DB;
  if (!original || !name || !/^rehearsal_[a-f0-9]{24}$/.test(name))
    throw new Error('Expected a separate recovery database');
  const copy = new URL(original);
  if (copy.pathname !== '/samtid') throw new Error('Unexpected database');
  copy.pathname = '/' + name;
  const before = await inspect(original);
  if (!Object.keys(before).length) throw new Error('Missing application data');
  const url = copy.href;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const sessions = await client.query(
      'SELECT 1 FROM kompass.auth_sessions LIMIT 1',
    );
    if (sessions.rowCount !== 0) throw new Error('Unexpected live session');
  } finally {
    await client.end();
  }
  assertPreserved(before, await inspect(url, before));
  await migrateDatabase(url);
  assertPreserved(before, await inspect(url, before));
  assertPreserved(before, await inspect(original, before));
  console.log(
    'Restored data and candidate upgrade verified',
    Object.keys(before).length,
  );
}
try {
  await verify();
} catch {
  console.error(
    'Recovery rehearsal failed. Keep the current database and investigate before upgrading.',
  );
  process.exitCode = 1;
}
