import type pg from 'pg';
import { withActor } from './groups';

export function createPushStore(pool: pg.Pool) {
  const run = (name: string) => (actor: string, endpoint: string) =>
    withActor(pool, actor, async (c) => {
      await c.query(`SELECT kompass.${name}($1)`, [endpoint]);
    });
  return {
    register: run('register_push_endpoint'),
    remove: run('remove_push_endpoint'),
  };
}

export type PushSend = (
  endpoint: string,
) => Promise<'sent' | 'gone' | 'failed'>;
// Worker role only. The push carries no content; the inbox remains the record.
export function createReminderNotifier(pool: pg.Pool, send: PushSend) {
  return async (reminder: string) => {
    const { rows } = await pool.query<{ endpoint: string }>(
      'SELECT endpoint FROM kompass.push_targets($1)',
      [reminder],
    );
    for (const { endpoint } of rows)
      if ((await send(endpoint)) === 'gone')
        await pool.query('SELECT kompass.forget_push_endpoint($1)', [endpoint]);
  };
}
