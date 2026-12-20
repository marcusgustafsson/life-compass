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
      const result = await db.execute<{ ready: boolean }>(
        sql`SELECT EXISTS(SELECT 1 FROM drizzle.__drizzle_migrations WHERE created_at = 1797760001000) AS ready`,
      );
      if (result.rows[0]?.ready !== true)
        throw new Error('Required migration unavailable');
    },
    close: () => pool.end(),
  };
}
