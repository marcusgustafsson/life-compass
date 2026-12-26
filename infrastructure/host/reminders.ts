import {
  createReminderWorkerPool,
  assertWorkerRole,
  runReminderLoop,
} from '../../packages/database/src/reminder-worker';
import { createReminderNotifier } from '../../packages/database/src/push';
import { createPushSender } from './push';
const url = new URL(process.env.WORKER_DATABASE_URL ?? '');
if (
  process.env.NODE_ENV !== 'production' ||
  url.hostname !== '127.0.0.1' ||
  url.username !== 'kompass_worker' ||
  url.pathname !== '/samtid'
)
  throw new Error('Expected isolated reminder database');
const report = ({ errors }: { errors: number }) => {
  if (errors) console.error('Reminder batch failed');
};
const pool = createReminderWorkerPool(
  {
    connectionString: url.href,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
    lock_timeout: 2000,
    max: 1,
  },
  report,
);
// Optional: without a key reminders still reach the in-app inbox.
const notify = process.env.VAPID_PRIVATE_KEY
  ? createReminderNotifier(
      pool,
      createPushSender({
        privateKey: process.env.VAPID_PRIVATE_KEY,
        subject: process.env.PUBLIC_ORIGIN ?? '',
      }),
    )
  : undefined;
const stop = new AbortController();
process.once('SIGTERM', () => stop.abort());
try {
  await assertWorkerRole(pool);
  await runReminderLoop(pool, {
    watch: true,
    signal: stop.signal,
    verify: () => assertWorkerRole(pool),
    report,
    ...(notify && { notify }),
  });
} catch {
  console.error('Reminder worker unavailable');
  process.exitCode = 1;
} finally {
  await pool.end();
}
