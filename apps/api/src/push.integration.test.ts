import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { beforeAll, afterAll, it, expect, vi } from 'vitest';
import { migrateDatabase } from '../../../packages/database/src/migrate';
import { assertWorkerRole } from '../../../packages/database/src/reminder-worker';
import { createReminderNotifier } from '../../../packages/database/src/push';
import { buildApp } from './app';

const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
const name = 'kompass_push_' + randomUUID().replaceAll('-', '');
const origin = 'http://localhost:5173';
const publicKey = 'B'.repeat(87);
const device = (label: string) => 'https://web.push.apple.com/' + label;
let runtime: pg.Pool,
  owner: pg.Pool,
  worker: pg.Pool,
  app: ReturnType<typeof buildApp>;
const people: Record<
  string,
  { id: string; personalWorkspaceId: string; cookie: string }
> = {};
async function send(
  who: string,
  method: 'POST' | 'DELETE',
  url: string,
  payload: object,
  csrf = true,
) {
  const cookie = people[who]!.cookie;
  const session = await app.inject({
    url: '/api/session',
    headers: { cookie },
  });
  return app.inject({
    method,
    url,
    headers: {
      cookie,
      origin,
      ...(csrf && { 'x-csrf-token': session.json().csrfToken }),
    },
    payload,
  });
}
const subscribe = (who: string, endpoint: string) =>
  send(who, 'POST', '/api/push/subscriptions', { endpoint });
const targets = async (reminder: string) =>
  (
    await worker.query('SELECT endpoint FROM kompass.push_targets($1)', [
      reminder,
    ])
  ).rows.map((row) => row.endpoint as string);
async function reminder(who: string, deliver: boolean) {
  const w = people[who]!.personalWorkspaceId;
  const root = '/api/workspaces/' + w;
  const settings = await send(who, 'POST', root + '/planning-settings', {
    timeZone: 'UTC',
  });
  expect(settings.statusCode, settings.body).toBe(200);
  const preference = (
    await app.inject({
      url: root + '/reminders',
      headers: { cookie: people[who]!.cookie },
    })
  ).json().preference;
  if (!preference.enabled)
    await send(who, 'POST', root + '/reminders/preferences', {
      enabled: true,
      expectedVersion: preference.version,
    });
  const created = await send(who, 'POST', root + '/reminders', {
    id: randomUUID(),
    title: 'Privat titel',
    localStart: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    timeZone: 'UTC',
    disambiguation: 'reject',
    weekStart: null,
  });
  expect(created.statusCode, created.body).toBe(200);
  const id = created.json().id as string;
  if (deliver) {
    await owner.query(
      "UPDATE kompass.reminders SET due_at=date_trunc('minute',clock_timestamp()-interval '1 minute'),local_start=date_trunc('minute',clock_timestamp()-interval '1 minute') AT TIME ZONE 'UTC',next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=$1",
      [id],
    );
    expect(
      (await worker.query('SELECT kompass.deliver_reminder($1) AS r', [id]))
        .rows[0].r,
    ).toBe('delivered');
  }
  return id;
}
beforeAll(async () => {
  if (
    !(
      await admin.query("SELECT 1 FROM pg_roles WHERE rolname='kompass_worker'")
    ).rowCount
  )
    await admin.query(
      (await readFile('packages/database/local-init.sql', 'utf8'))
        .split('\n')
        .find((line) => line.startsWith('CREATE ROLE kompass_worker'))!,
    );
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  owner = new pg.Pool({ connectionString: url.toString() });
  await migrateDatabase(url.toString());
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtime = new pg.Pool({ connectionString: url.toString(), max: 4 });
  url.username = 'kompass_worker';
  url.password = 'local_worker_only';
  worker = new pg.Pool({ connectionString: url.toString(), max: 2 });
  app = buildApp({
    probe: async () => {},
    accounts: {
      pool: runtime,
      config: {
        mode: 'development',
        origin,
        secret: 'fictional-secret-at-least-32-characters',
        pushPublicKey: publicKey,
      },
    },
  });
  await app.ready();
  for (const who of ['alex', 'bea']) {
    const initial = await app.inject('/api/session');
    const cookie = String(initial.headers['set-cookie']).split(';')[0]!;
    const login = await app.inject({
      method: 'POST',
      url: '/api/development/accounts',
      headers: { cookie, origin, 'x-csrf-token': initial.json().csrfToken },
      payload: { email: who + '@example.test', displayName: who },
    });
    const signed = String(login.headers['set-cookie']).split(';')[0]!;
    people[who] = {
      ...(
        await app.inject({ url: '/api/session', headers: { cookie: signed } })
      ).json().user,
      cookie: signed,
    };
  }
});
afterAll(async () => {
  await worker?.end();
  await app?.close();
  await runtime?.end();
  await owner?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});
it('requires a signed-in person, CSRF and a known push service to register a device', async () => {
  expect((await app.inject('/api/push')).statusCode).toBe(401);
  expect(
    (
      await app.inject({
        url: '/api/push',
        headers: { cookie: people.alex!.cookie },
      })
    ).json(),
  ).toEqual({ publicKey });
  expect(
    (
      await app.inject({
        method: 'POST',
        url: '/api/push/subscriptions',
        headers: { origin },
        payload: { endpoint: device('anonymous') },
      })
    ).statusCode,
  ).toBeGreaterThanOrEqual(401);
  expect(
    (
      await send(
        'alex',
        'POST',
        '/api/push/subscriptions',
        { endpoint: device('no-csrf') },
        false,
      )
    ).statusCode,
  ).toBe(403);
  expect(
    (await subscribe('alex', 'https://internal.test/hook')).statusCode,
  ).toBe(400);
  expect(
    (await owner.query('SELECT 1 FROM kompass.push_subscriptions')).rowCount,
  ).toBe(0);
});
it('targets only the reminder owner’s devices, only after delivery, and moves a shared device to its latest user', async () => {
  expect((await subscribe('alex', device('alex-phone'))).statusCode).toBe(200);
  expect((await subscribe('alex', device('alex-phone'))).statusCode).toBe(200);
  expect((await subscribe('alex', device('shared-tablet'))).statusCode).toBe(
    200,
  );
  expect((await subscribe('bea', device('bea-phone'))).statusCode).toBe(200);
  expect(await targets(await reminder('alex', false))).toEqual([]);
  const delivered = await reminder('alex', true);
  expect((await targets(delivered)).sort()).toEqual([
    device('alex-phone'),
    device('shared-tablet'),
  ]);
  expect((await subscribe('bea', device('shared-tablet'))).statusCode).toBe(
    200,
  );
  expect(await targets(delivered)).toEqual([device('alex-phone')]);
  // Another person cannot remove a device they do not own.
  expect(
    (
      await send('bea', 'DELETE', '/api/push/subscriptions', {
        endpoint: device('alex-phone'),
      })
    ).statusCode,
  ).toBe(200);
  expect(await targets(delivered)).toEqual([device('alex-phone')]);
});
it('sends without content, forgets expired devices and lets a person turn a device off', async () => {
  const delivered = await reminder('bea', true);
  const sender = vi.fn(async (endpoint: string) =>
    endpoint === device('bea-phone') ? ('gone' as const) : ('sent' as const),
  );
  await createReminderNotifier(worker, sender)(delivered);
  expect(sender.mock.calls.map(([endpoint]) => endpoint).sort()).toEqual([
    device('bea-phone'),
    device('shared-tablet'),
  ]);
  expect(JSON.stringify(sender.mock.calls)).not.toContain('Privat titel');
  expect(await targets(delivered)).toEqual([device('shared-tablet')]);
  expect(
    (
      await send('bea', 'DELETE', '/api/push/subscriptions', {
        endpoint: device('shared-tablet'),
      })
    ).statusCode,
  ).toBe(200);
  expect(await targets(delivered)).toEqual([]);
});
it('keeps at most ten devices per person by dropping the oldest', async () => {
  for (let i = 0; i < 12; i++)
    expect((await subscribe('bea', device('bea-' + i))).statusCode).toBe(200);
  expect(
    (
      await owner.query(
        'SELECT endpoint FROM kompass.push_subscriptions WHERE user_id=$1 ORDER BY created_at',
        [people.bea!.id],
      )
    ).rows.map((row) => row.endpoint),
  ).toEqual(Array.from({ length: 10 }, (_, i) => device('bea-' + (i + 2))));
});
it('gives neither the runtime nor the worker role direct table access or each other’s functions', async () => {
  await expect(assertWorkerRole(worker)).resolves.toBeUndefined();
  for (const pool of [runtime, worker])
    for (const sql of [
      'SELECT * FROM kompass.push_subscriptions',
      "INSERT INTO kompass.push_subscriptions(endpoint,user_id) VALUES('https://web.push.apple.com/x',gen_random_uuid())",
      'DELETE FROM kompass.push_subscriptions',
    ])
      await expect(pool.query(sql)).rejects.toThrow(/permission denied/);
  await expect(
    worker.query(
      "SELECT kompass.register_push_endpoint('https://web.push.apple.com/x')",
    ),
  ).rejects.toThrow(/permission denied/);
  await expect(
    runtime.query('SELECT * FROM kompass.push_targets($1)', [randomUUID()]),
  ).rejects.toThrow(/permission denied/);
  await expect(
    runtime.query(
      "SELECT kompass.forget_push_endpoint('https://web.push.apple.com/x')",
    ),
  ).rejects.toThrow(/permission denied/);
  // Without an identity the runtime function fails closed.
  await expect(
    runtime.query(
      "SELECT kompass.register_push_endpoint('https://web.push.apple.com/x')",
    ),
  ).rejects.toThrow();
});
