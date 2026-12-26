import pg from 'pg';
import { setTimeout as delay } from 'node:timers/promises';
import {
  validateLocalRole,
  localDatabaseUrl,
  assertWorkerPrivileges,
} from './local-roles';
type Counts = {
  candidates: number;
  delivered: number;
  suppressed: number;
  skipped: number;
  retry: number;
  failed: number;
  errors: number;
};
export function workerOptions(
  env: Record<string, string | undefined>,
  args: string[],
) {
  if (!['development', 'test'].includes(env.NODE_ENV ?? ''))
    throw new Error('LOCAL_MODE_REQUIRED');
  if (args.length > 1 || (args.length === 1 && args[0] !== '--watch'))
    throw new Error('INVALID_ARGUMENTS');
  const connectionString = localDatabaseUrl(env.WORKER_DATABASE_URL ?? '');
  return {
    connectionString,
    watch: args.length === 1,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
    lock_timeout: 2000,
    max: 1,
  };
}
export async function assertWorkerRole(pool: pg.Pool) {
  const current = (
    await pool.query(
      `SELECT r.*, (SELECT count(*)::integer FROM pg_auth_members WHERE member=r.oid) AS memberships FROM pg_roles r WHERE rolname=current_user`,
    )
  ).rows[0];
  validateLocalRole(current, 'kompass_worker');
  await assertWorkerPrivileges(pool);
}
export async function runReminderBatch(
  pool: pg.Pool,
  limit = 50,
  signal?: AbortSignal,
  notify?: (id: string) => Promise<void>,
): Promise<Counts> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    throw new Error('INVALID_BATCH');
  const counts: Counts = {
    candidates: 0,
    delivered: 0,
    suppressed: 0,
    skipped: 0,
    retry: 0,
    failed: 0,
    errors: 0,
  };
  if (signal?.aborted) return counts;
  const rows = (
    await pool.query('SELECT * FROM kompass.due_reminder_ids($1)', [limit])
  ).rows;
  counts.candidates = rows.length;
  for (const row of rows) {
    if (signal?.aborted) break;
    let c: pg.PoolClient | undefined;
    let delivered = false;
    try {
      c = await pool.connect();
      await c.query('BEGIN');
      await c.query(
        "SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='5s'",
      );
      const result = (
        await c.query('SELECT kompass.deliver_reminder($1) AS result', [row.id])
      ).rows[0]?.result as string;
      if (
        !['delivered', 'suppressed', 'skipped', 'retry', 'failed'].includes(
          result,
        )
      )
        throw new Error('INVALID_DELIVERY_RESULT');
      await c.query('COMMIT');
      delivered = result === 'delivered';
      counts[
        result as 'delivered' | 'suppressed' | 'skipped' | 'retry' | 'failed'
      ]++;
    } catch {
      counts.errors++;
      if (c) {
        try {
          await c.query('ROLLBACK');
        } catch {
          c.release(true);
          c = undefined;
        }
      }
    } finally {
      c?.release();
    }
    // shortcut: best effort after commit, so a crash here loses the push but not the inbox entry; add an outbox if pushes must be guaranteed.
    if (delivered) await notify?.(row.id).catch(() => {});
  }
  return counts;
}
export async function runReminderLoop(
  pool: pg.Pool,
  options: {
    watch: boolean;
    signal: AbortSignal;
    report: (counts: Counts | { errors: number }) => void;
    wait?: (ms: number) => Promise<void>;
    verify?: () => Promise<void>;
    notify?: (id: string) => Promise<void>;
  },
) {
  while (!options.signal.aborted) {
    try {
      await options.verify?.();
      options.report(
        await runReminderBatch(pool, 50, options.signal, options.notify),
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'UNSAFE_DATABASE_ROLE')
        throw error;
      options.report({ errors: 1 });
    }
    if (!options.watch || options.signal.aborted) break;
    try {
      await (options.wait
        ? options.wait(30000)
        : delay(30000, undefined, { signal: options.signal }));
    } catch {
      if (!options.signal.aborted) throw new Error('WORKER_WAIT_FAILED');
    }
  }
}

export function createReminderWorkerPool(
  config: pg.PoolConfig,
  report: (counts: { errors: number }) => void,
) {
  const pool = new pg.Pool(config);
  pool.on('error', () => report({ errors: 1 }));
  return pool;
}
