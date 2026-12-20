import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from '../../../packages/database/src/migrate';
import { createGroupStore, withActor } from '@kompass/database/groups';
import { buildApp } from './app';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
const name = 'kompass_planning_' + randomUUID().replaceAll('-', '');
const origin = 'http://localhost:5173';
let runtime: pg.Pool;
let migrationUrl: string;
let baselineGroup: string;
let app: ReturnType<typeof buildApp>;
let store: ReturnType<typeof createGroupStore>;
const identities: Record<
  string,
  { id: string; personalWorkspaceId: string; cookie: string }
> = {};
beforeAll(async () => {
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  migrationUrl = url.toString();
  const baseline = await mkdtemp(join(tmpdir(), 'kompass-pre-compass-'));
  try {
    await cp('packages/database/migrations', baseline, { recursive: true });
    const journalPath = join(baseline, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(journalPath, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 2,
    );
    await writeFile(journalPath, JSON.stringify(journal));
    await migrateDatabase(migrationUrl, { migrationsFolder: baseline });
  } finally {
    await rm(baseline, { recursive: true, force: true });
  }
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtime = new pg.Pool({ connectionString: url.toString(), max: 1 });
  store = createGroupStore(runtime);
  app = buildApp({
    probe: async () => {},
    accounts: {
      pool: runtime,
      config: {
        mode: 'development',
        origin,
        secret: 'fictional-secret-at-least-32-characters',
      },
    },
  });
  await app.ready();
  for (const person of ['alex', 'bea', 'outsider']) {
    const session = await app.inject('/api/session');
    const cookie = String(session.headers['set-cookie']).split(';')[0]!;
    const login = await app.inject({
      method: 'POST',
      url: '/api/development/accounts',
      headers: { cookie, origin, 'x-csrf-token': session.json().csrfToken },
      payload: { email: person + '@example.test', displayName: person },
    });
    expect(login.statusCode).toBe(200);
    const signed = String(login.headers['set-cookie']).split(';')[0]!;
    const account = (
      await app.inject({ url: '/api/session', headers: { cookie: signed } })
    ).json().user;
    identities[person] = { ...account, cookie: signed };
  }
  baselineGroup = await store.create(identities.alex!.id, 'Befintlig grupp');
  await migrateDatabase(migrationUrl);
});
afterAll(async () => {
  await app?.close();
  await runtime?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});
async function get(person: string, path = '/api/overview') {
  return app.inject({
    url: path,
    headers: { cookie: identities[person]!.cookie },
  });
}

async function post(person: string, path: string, payload: object) {
  const cookie = identities[person]!.cookie;
  const session = await app.inject({
    url: '/api/session',
    headers: { cookie },
  });
  return app.inject({
    method: 'POST',
    url: path,
    headers: { cookie, origin, 'x-csrf-token': session.json().csrfToken },
    payload,
  });
}
const item = (title: string) => ({
  kind: 'area',
  title,
  description: 'Vad området betyder',
  desired: 'Mer utrymme',
  principles: 'Varsamhet',
});
const path = (person: string) =>
  '/api/workspaces/' + identities[person]!.personalWorkspaceId + '/compass';
it('creates, edits and archives independent compass content with optimistic conflict protection', async () => {
  const p = path('alex');
  expect((await get('alex', p)).statusCode).toBe(200);
  const created = await post('alex', p, item('Återhämtning'));
  expect(created.statusCode).toBe(200);
  const row = created.json();
  expect(row.version).toBe(1);
  const edited = await post('alex', p + '/' + row.id, {
    ...item('Vila'),
    archived: false,
    expectedVersion: 1,
  });
  expect(edited.statusCode).toBe(200);
  expect(edited.json().version).toBe(2);
  expect(
    (
      await post('alex', p + '/' + row.id, {
        ...item('Föråldrad'),
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (
      await post('alex', p + '/' + row.id, {
        ...item('Vila'),
        archived: true,
        expectedVersion: 2,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (await get('alex', p))
      .json()
      .items.find((x: { id: string }) => x.id === row.id).archived,
  ).toBe(true);
  expect((await get('bea', path('bea'))).json().items).toEqual([]);
});
it('rejects anonymous, unrelated, invalid and cross-workspace compass operations at API and database boundaries', async () => {
  const p = path('alex');
  expect((await app.inject(p)).statusCode).toBe(401);
  expect((await get('bea', p)).statusCode).toBe(404);
  expect((await post('bea', p, item('Otillåtet'))).statusCode).toBe(404);
  expect((await post('alex', p, { ...item(' ') })).statusCode).toBe(400);
  expect((await post('alex', p, { ...item('x'.repeat(81)) })).statusCode).toBe(
    400,
  );
  const created = await post('alex', p, item('Privat'));
  expect(created.statusCode).toBe(200);
  expect(
    (
      await post('bea', path('bea') + '/' + created.json().id, {
        ...item('Flytt'),
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(404);
  expect(
    await withActor(
      runtime,
      identities.bea!.id,
      async (c) =>
        (
          await c.query(
            'SELECT * FROM kompass.compass_items WHERE workspace_id=$1',
            [identities.alex!.personalWorkspaceId],
          )
        ).rowCount,
    ),
  ).toBe(0);
  await expect(
    withActor(runtime, identities.alex!.id, async (c) =>
      c.query('UPDATE kompass.compass_items SET workspace_id=$1 WHERE id=$2', [
        identities.bea!.personalWorkspaceId,
        created.json().id,
      ]),
    ),
  ).rejects.toThrow();
  expect(
    (await runtime.query('SELECT * FROM kompass.compass_items')).rowCount,
  ).toBe(0);
});
it('allows collaborative group edits but immediately rejects removed members and never exposes personal items', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const g = await store.create(a.id, 'Gemensam riktning');
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, g, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const group = (await store.list(a.id)).find((x) => x.id === g)!;
  const p = '/api/workspaces/' + group.workspaceId + '/compass';
  const created = await post('alex', p, item('Tillsammans'));
  expect(created.statusCode).toBe(200);
  const changed = await post('bea', p + '/' + created.json().id, {
    ...item('Vår tid'),
    archived: false,
    expectedVersion: 1,
  });
  expect(changed.statusCode).toBe(200);
  expect(JSON.stringify((await get('bea', p)).json())).not.toContain('Privat');
  await store.removeMember(a.id, g, b.id);
  expect((await get('bea', p)).statusCode).toBe(404);
  expect(
    (
      await post('bea', p + '/' + created.json().id, {
        ...item('Sen ändring'),
        archived: false,
        expectedVersion: 2,
      })
    ).statusCode,
  ).toBe(404);
});

it('preserves existing accounts, groups and workspaces through the content upgrade and replay', async () => {
  await migrateDatabase(migrationUrl);
  for (const actor of Object.values(identities))
    expect((await store.profile(actor.id))?.personalWorkspaceId).toBe(
      actor.personalWorkspaceId,
    );
  expect(
    (await store.list(identities.alex!.id)).find((g) => g.id === baselineGroup)
      ?.name,
  ).toBe('Befintlig grupp');
  expect((await get('alex', path('alex'))).statusCode).toBe(200);
});
