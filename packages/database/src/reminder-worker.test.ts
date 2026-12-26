import { it, expect, vi } from 'vitest';
import type pg from 'pg';
import {
  workerOptions,
  assertWorkerRole,
  runReminderBatch,
  runReminderLoop,
} from './reminder-worker';
import { localRoleOptions, validateLocalRole } from './local-roles';
const role = {
  rolname: 'kompass_worker',
  rolsuper: false,
  rolcreatedb: false,
  rolcreaterole: false,
  rolinherit: false,
  rolbypassrls: false,
  rolreplication: false,
  rolcanlogin: true,
  memberships: 0,
};
it('refuses incorrect modes, arguments, URLs and privileged or substituted roles', async () => {
  const env = {
    NODE_ENV: 'development',
    WORKER_DATABASE_URL:
      'postgres://kompass_worker:fictional@localhost:55432/kompass',
  };
  expect(workerOptions(env, ['--watch'])).toMatchObject({
    watch: true,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
    lock_timeout: 2000,
  });
  for (const [e, args] of [
    [{ ...env, NODE_ENV: 'production' }, []],
    [env, ['--unknown']],
    [env, ['--watch', '--watch']],
    [{ ...env, WORKER_DATABASE_URL: '' }, []],
  ] as const)
    expect(() => workerOptions(e, [...args])).toThrow();
  const pool = (row: object) =>
    ({
      query: vi
        .fn()
        .mockResolvedValueOnce({ rows: [row] })
        .mockResolvedValue({ rows: [{ safe: true }] }),
    }) as unknown as pg.Pool;
  await expect(assertWorkerRole(pool(role))).resolves.toBeUndefined();
  for (const row of [
    { ...role, rolname: 'kompass_app' },
    { ...role, rolsuper: true },
    { ...role, memberships: 1 },
    { ...role, rolinherit: true },
  ])
    await expect(assertWorkerRole(pool(row))).rejects.toThrow();
});
it('bounds local role setup and validates existing roles without changing credentials', () => {
  expect(
    localRoleOptions({
      NODE_ENV: 'test',
      MIGRATION_DATABASE_URL:
        'postgres://owner:fictional@127.0.0.1:55432/postgres',
    }),
  ).toContain('127.0.0.1');
  for (const env of [
    {
      NODE_ENV: 'production',
      MIGRATION_DATABASE_URL: 'postgres://owner@localhost/x',
    },
    {
      NODE_ENV: 'development',
      MIGRATION_DATABASE_URL: 'postgres://owner@remote.example/x',
    },
  ])
    expect(() => localRoleOptions(env)).toThrow();
  expect(() => validateLocalRole(role, 'kompass_worker')).not.toThrow();
  expect(() =>
    validateLocalRole({ ...role, rolbypassrls: true }, 'kompass_worker'),
  ).toThrow();
});
it('commits per item, reports only counts and continues after an individual connection failure', async () => {
  const commands: string[] = [];
  const client = {
    query: vi.fn(async (sql: string) => {
      commands.push(sql);
      return {
        rows: sql.includes('deliver_reminder') ? [{ result: 'delivered' }] : [],
      };
    }),
    release: vi.fn(),
  };
  const pool = {
    query: vi.fn().mockResolvedValue({ rows: [{ id: 'one' }, { id: 'two' }] }),
    connect: vi
      .fn()
      .mockRejectedValueOnce(new Error('private connection detail'))
      .mockResolvedValueOnce(client),
  } as unknown as pg.Pool;
  const result = await runReminderBatch(pool);
  expect(result).toEqual({
    candidates: 2,
    delivered: 1,
    suppressed: 0,
    skipped: 0,
    retry: 0,
    failed: 0,
    errors: 1,
  });
  expect(commands).toContain('BEGIN');
  expect(commands).toContain('COMMIT');
  expect(client.release).toHaveBeenCalledOnce();
  expect(JSON.stringify(result)).not.toMatch(/one|two|private/);
  await expect(runReminderBatch(pool, 51)).rejects.toThrow();
});
it('rolls back failed transactions and gracefully stops before another candidate or watch tick', async () => {
  const control = new AbortController();
  const commands: string[] = [];
  const client = {
    query: vi.fn(async (sql: string) => {
      commands.push(sql);
      if (sql.includes('deliver_reminder')) {
        control.abort();
        throw new Error('fictional');
      }
      return { rows: [] };
    }),
    release: vi.fn(),
  };
  const pool = {
    query: vi.fn().mockResolvedValue({ rows: [{ id: 'one' }, { id: 'two' }] }),
    connect: vi.fn().mockResolvedValue(client),
  } as unknown as pg.Pool;
  expect((await runReminderBatch(pool, 50, control.signal)).errors).toBe(1);
  expect(commands).toContain('ROLLBACK');
  expect(pool.connect).toHaveBeenCalledOnce();
  const stop = new AbortController(),
    wait = vi.fn(async (ms: number) => {
      expect(ms).toBe(30000);
      stop.abort();
    }),
    report = vi.fn();
  const empty = {
    query: vi.fn().mockResolvedValue({ rows: [] }),
  } as unknown as pg.Pool;
  await runReminderLoop(empty, {
    watch: true,
    signal: stop.signal,
    wait,
    report,
  });
  expect(wait).toHaveBeenCalledOnce();
  expect(report).toHaveBeenCalledOnce();
  expect(empty.query).toHaveBeenCalledOnce();
});
it('keeps watch connection failures generic and proceeds on the next bounded tick', async () => {
  const stop = new AbortController();
  let ticks = 0;
  const pool = {
    query: vi
      .fn()
      .mockRejectedValueOnce(new Error('sensitive database text'))
      .mockResolvedValue({ rows: [] }),
  } as unknown as pg.Pool;
  const report = vi.fn();
  await runReminderLoop(pool, {
    watch: true,
    signal: stop.signal,
    wait: async () => {
      if (++ticks === 2) stop.abort();
    },
    report,
  });
  expect(report.mock.calls[0]).toEqual([{ errors: 1 }]);
  expect(JSON.stringify(report.mock.calls)).not.toContain('sensitive');
  expect(pool.query).toHaveBeenCalledTimes(2);
});
it('retries unavailable startup verification in watch mode but stops on an unsafe role', async () => {
  const stop = new AbortController();
  let ticks = 0;
  const verify = vi
    .fn()
    .mockRejectedValueOnce(new Error('connection unavailable'))
    .mockResolvedValue(undefined);
  const pool = {
    query: vi.fn().mockResolvedValue({ rows: [] }),
  } as unknown as pg.Pool;
  const report = vi.fn();
  await runReminderLoop(pool, {
    watch: true,
    signal: stop.signal,
    verify,
    wait: async () => {
      if (++ticks === 2) stop.abort();
    },
    report,
  });
  expect(verify).toHaveBeenCalledTimes(2);
  expect(pool.query).toHaveBeenCalledOnce();
  expect(report.mock.calls[0]).toEqual([{ errors: 1 }]);
  await expect(
    runReminderLoop(pool, {
      watch: true,
      signal: new AbortController().signal,
      verify: async () => {
        throw new Error('UNSAFE_DATABASE_ROLE');
      },
      report,
    }),
  ).rejects.toThrow('UNSAFE_DATABASE_ROLE');
});
it('rejects local-looking connection strings that override the real connection target', () => {
  for (const suffix of [
    '?host=remote.example',
    '?hostaddr=192.0.2.1',
    '?port=6000',
    '?host=%2Ftmp%2Fpostgres',
    '#fragment',
  ]) {
    const url = 'postgres://worker:fictional@localhost:55432/postgres' + suffix;
    expect(() =>
      localRoleOptions({
        NODE_ENV: 'development',
        MIGRATION_DATABASE_URL: url,
      }),
    ).toThrow();
    expect(() =>
      workerOptions({ NODE_ENV: 'development', WORKER_DATABASE_URL: url }, []),
    ).toThrow();
  }
});
it('handles an idle pool error generically and continues the next watch tick', async () => {
  const { createReminderWorkerPool } = await import('./reminder-worker');
  const report = vi.fn(),
    stop = new AbortController();
  let ticks = 0;
  const pool = createReminderWorkerPool(
    { connectionString: 'postgres://fictional@localhost:1/test' },
    report,
  );
  vi.spyOn(pool, 'query').mockResolvedValue({ rows: [] } as never);
  try {
    await runReminderLoop(pool, {
      watch: true,
      signal: stop.signal,
      report,
      wait: async () => {
        if (++ticks === 1)
          expect(() =>
            pool.emit('error', new Error('private database detail')),
          ).not.toThrow();
        else stop.abort();
      },
    });
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(report.mock.calls).toContainEqual([{ errors: 1 }]);
    expect(JSON.stringify(report.mock.calls)).not.toContain('private');
  } finally {
    await pool.end();
  }
});
it('notifies after commit for delivered reminders only and ignores notification failures', async () => {
  const commands: string[] = [];
  const results = ['delivered', 'suppressed', 'delivered'];
  const client = {
    query: vi.fn(async (sql: string) => {
      commands.push(sql);
      return {
        rows: sql.includes('deliver_reminder')
          ? [{ result: results.shift() }]
          : [],
      };
    }),
    release: vi.fn(),
  };
  const pool = {
    query: vi
      .fn()
      .mockResolvedValue({ rows: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] }),
    connect: vi.fn().mockResolvedValue(client),
  } as unknown as pg.Pool;
  const notify = vi.fn(async (id: string) => {
    expect(commands.at(-1)).toBe('COMMIT');
    if (id === 'a') throw new Error('private push detail');
  });
  const counts = await runReminderBatch(pool, 50, undefined, notify);
  expect(notify.mock.calls).toEqual([['a'], ['c']]);
  expect(counts).toMatchObject({ delivered: 2, suppressed: 1, errors: 0 });
});
