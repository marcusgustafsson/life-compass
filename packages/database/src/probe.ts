import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
export function createDatabase(connectionString: string) {
  const pool = new pg.Pool({
    connectionString,
    max: 4,
    connectionTimeoutMillis: 1000,
    statement_timeout: 1000,
    query_timeout: 1500,
    idleTimeoutMillis: 10000,
  });
  // Idle connection errors must not terminate the API during an outage.
  pool.on('error', () => {});
  const db = drizzle(pool);
  return {
    pool,
    async probe() {
      await assertRuntimeRole(pool);
      const result = await db.execute<{ ready: boolean }>(
        sql`SELECT EXISTS(SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797760002000) AS ready`,
      );
      if (result.rows[0]?.ready !== true)
        throw new Error('Required migration unavailable');
    },
    close: () => pool.end(),
  };
}

/** Fail closed if configuration accidentally supplies a migration/privileged credential. */
export async function assertRuntimeRole(pool: pg.Pool): Promise<void> {
  const result = await pool.query<{ safe: boolean }>(`
    SELECT current_user='kompass_app' AND NOT EXISTS (
      SELECT 1 FROM pg_roles role
      WHERE pg_has_role(current_user,role.oid,'MEMBER') AND (
        role.rolsuper OR role.rolbypassrls OR role.rolcreaterole OR role.rolcreatedb OR
        role.oid IN (SELECT relowner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('kompass','drizzle')) OR
        role.oid IN (SELECT nspowner FROM pg_namespace WHERE nspname IN ('kompass','drizzle'))
      )
    ) AS safe`);
  if (result.rows[0]?.safe !== true)
    throw new Error('Restricted runtime database role required');
}
