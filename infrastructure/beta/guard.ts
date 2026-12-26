import pg from 'pg';
import { createHash } from 'node:crypto';

export type Evidence = Record<string, { columns: string[]; digest: string }>;

export function assertPreserved(before: Evidence, after: Evidence) {
  for (const [table, saved] of Object.entries(before)) {
    const current = after[table];
    if (
      !current ||
      current.digest !== saved.digest ||
      JSON.stringify(current.columns) !== JSON.stringify(saved.columns)
    ) {
      throw new Error('Record verification failed: ' + table);
    }
  }
}

// Small offline beta only. Compare every original column, including versions and references.
// No row values or digests go to the log or into the repository.
export async function inspect(
  url: string,
  baseline?: Evidence,
): Promise<Evidence> {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await db.query("SET LOCAL time zone 'UTC'");
    const { rows } = await db.query<{ name: string; columns: string[] }>(`
      SELECT c.relname AS name,array_agg(a.attname::text ORDER BY a.attnum) AS columns
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
      WHERE n.nspname='kompass' AND c.relkind IN ('r','p') AND c.relname<>'auth_sessions'
      GROUP BY c.relname`);
    const evidence: Evidence = Object.create(null);
    for (const { name, columns } of rows) {
      const selected = baseline?.[name]?.columns ?? columns;
      const fields = selected.map(pg.escapeIdentifier).join(',');
      const records = await db.query<{ value: string }>(
        `SELECT to_jsonb(t)::text AS value FROM (SELECT ${fields} FROM kompass.${pg.escapeIdentifier(name)}) AS t ORDER BY to_jsonb(t)::text COLLATE "C"`,
      );
      const hash = createHash('sha256');
      for (const row of records.rows) hash.update(row.value).update('\n');
      evidence[name] = { columns: selected, digest: hash.digest('hex') };
    }
    await db.query('COMMIT');
    return evidence;
  } finally {
    await db.end();
  }
}
