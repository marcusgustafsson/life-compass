import pg from 'pg';
import { existsSync } from 'node:fs';
import {
  workerOptions,
  assertWorkerRole,
  runReminderLoop,
} from './reminder-worker';
if (existsSync('.env')) process.loadEnvFile('.env');
let pool: pg.Pool | undefined;
const stop = new AbortController();
const shutdown = () => stop.abort();
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
try {
  const { watch, ...config } = workerOptions(
    process.env,
    process.argv.slice(2),
  );
  pool = new pg.Pool(config);
  await runReminderLoop(pool, {
    watch,
    verify: () => assertWorkerRole(pool!),
    signal: stop.signal,
    report: (counts) => {
      console.info(JSON.stringify(counts));
      if (counts.errors && !watch) process.exitCode = 1;
    },
  });
} catch {
  console.error('Reminder worker failed');
  process.exitCode = 1;
} finally {
  await pool?.end();
  process.removeListener('SIGINT', shutdown);
  process.removeListener('SIGTERM', shutdown);
}
