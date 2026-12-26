import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from '../../../packages/database/src/migrate';
import { createGroupStore, withActor } from '@kompass/database/groups';
import { buildApp } from './app';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
const name = 'kompass_checkins_' + randomUUID().replaceAll('-', '');
const origin = 'http://localhost:5173';
let runtime: pg.Pool;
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
  await migrateDatabase(url.toString());
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtime = new pg.Pool({ connectionString: url.toString(), max: 5 });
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
  for (const person of ['alex', 'bea', 'third', 'outsider']) {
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
});
afterAll(async () => {
  await app?.close();
  await runtime?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});
async function get(person: string, path = '/api/check-ins') {
  return app.inject({
    url: path,
    headers: { cookie: identities[person]!.cookie },
  });
}
const latest = '/api/check-ins/latest';
const entry = {
  action: 'create',
  day: '2022-01-01',
  mood: 'okay',
  energy: 5,
  needs: ['rest'],
  note: 'Only in my journal',
  share: null,
};
async function send(person: string, payload: object) {
  const cookie = identities[person]!.cookie;
  const csrf = (await get(person, '/api/session')).json().csrfToken;
  return app.inject({
    method: 'POST',
    url: '/api/check-ins',
    headers: { origin, cookie, 'x-csrf-token': csrf },
    payload,
  });
}
async function join(group: string, person: string) {
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(
    identities.alex!.id,
    group,
    person + '@example.test',
    token,
  );
  await store.acceptInvitation(identities[person]!.id, token);
}
async function household() {
  const groupId = await store.create(identities.alex!.id, 'Hem');
  await join(groupId, 'bea');
  await join(groupId, 'third');
  const workspace = (await store.list(identities.alex!.id)).find(
    (g) => g.id === groupId,
  )!.workspaceId;
  return {
    share: { groupId, recipientId: identities.bea!.id },
    scope: latest + '?workspace=' + workspace,
  };
}
it('requires authentication, csrf, strict input and a valid planning day', async () => {
  expect((await app.inject('/api/check-ins')).statusCode).toBe(401);
  expect((await app.inject(latest)).statusCode).toBe(401);
  expect(
    (
      await app.inject({
        method: 'POST',
        url: '/api/check-ins',
        payload: entry,
        headers: { cookie: identities.alex!.cookie, origin },
      })
    ).statusCode,
  ).toBe(403);
  for (const patch of [
    { ownerId: identities.bea!.id },
    { day: '2099-12-01' },
    { energy: 0 },
    { needs: ['rest', 'rest'] },
  ]) {
    const r = await send('alex', { ...entry, ...patch });
    expect(r.statusCode).toBe(400);
    expect(r.body).not.toContain(entry.note);
  }
  expect((await get('alex')).json().entries).toEqual([]);
});
it('keeps history and notes owner-only, protects cross-actor writes, version checks and deletion', async () => {
  const r = await send('alex', entry);
  expect(r.statusCode).toBe(200);
  const { id } = r.json();
  const edit = {
    action: 'edit',
    id,
    expectedVersion: 1,
    day: entry.day,
    energy: null,
    mood: 'great',
    needs: [],
    note: 'changed',
  };
  expect((await get('alex')).json().entries[0]).toMatchObject({
    id,
    version: 1,
    note: entry.note,
  });
  expect((await get('alex', latest)).body).not.toContain(entry.note);
  expect((await get('bea')).json().entries).toEqual([]);
  expect(
    (
      await get(
        'bea',
        latest + '?workspace=' + identities.alex!.personalWorkspaceId,
      )
    ).statusCode,
  ).toBe(404);
  for (const change of [edit, { action: 'delete', id, expectedVersion: 1 }]) {
    expect((await send('bea', change)).statusCode).toBe(404);
  }
  expect(
    (
      await withActor(runtime, identities.bea!.id, (c) =>
        c.query('SELECT * FROM kompass.check_ins WHERE id=$1', [id]),
      )
    ).rowCount,
  ).toBe(0);
  expect(
    (await runtime.query('SELECT * FROM kompass.check_ins')).rowCount,
  ).toBe(0);
  expect((await send('alex', edit)).statusCode).toBe(200);
  expect((await send('alex', edit)).statusCode).toBe(409);
  expect(
    (await send('alex', { action: 'delete', id, expectedVersion: 2 }))
      .statusCode,
  ).toBe(200);
  expect((await get('alex')).json().entries).toEqual([]);
});
it('filters before ranking, narrows fields, and ends access on edit, revoke and deletion', async () => {
  const { share, scope } = await household();
  for (const recipientId of [identities.alex!.id, identities.outsider!.id]) {
    expect(
      (await send('alex', { ...entry, share: { ...share, recipientId } }))
        .statusCode,
    ).toBe(404);
  }
  expect((await get('alex')).json().entries).toEqual([]);
  const r = await send('alex', { ...entry, share });
  expect(r.statusCode).toBe(200);
  const { id } = r.json();
  const before = (await get('bea', scope)).json();
  expect(before).toEqual({
    actorId: identities.bea!.id,
    own: null,
    shared: [
      {
        day: entry.day,
        mood: 'okay',
        energy: 5,
        needs: ['rest'],
        groupName: 'Hem',
        name: 'alex',
        sent: false,
      },
    ],
  });
  expect((await get('third', scope)).json().shared).toEqual([]);
  expect((await get('outsider', scope)).statusCode).toBe(404);
  expect((await get('alex', scope)).json().shared[0]).toMatchObject({
    sent: true,
    name: 'bea',
  });
  expect(
    (
      await get(
        'bea',
        latest + '?workspace=' + identities.bea!.personalWorkspaceId,
      )
    ).json().shared,
  ).toEqual([]);
  expect(
    (await send('alex', { ...entry, day: '2024-01-01', mood: 'heavy' }))
      .statusCode,
  ).toBe(200);
  expect((await get('bea', scope)).json()).toEqual(before);
  expect((await get('alex', latest)).json().own.mood).toBe('heavy');
  const base = { id, expectedVersion: 1 };
  expect((await send('alex', { ...base, action: 'revoke' })).statusCode).toBe(
    200,
  );
  expect((await get('bea', latest)).json().shared).toEqual([]);
  expect(
    (await send('alex', { ...base, action: 'share', share })).statusCode,
  ).toBe(409);
  expect(
    (await send('alex', { id, expectedVersion: 2, action: 'share', share }))
      .statusCode,
  ).toBe(200);
  const { share: unused, ...values } = entry;
  expect(unused).toBeNull();
  expect(
    (await send('alex', { ...values, id, expectedVersion: 3, action: 'edit' }))
      .statusCode,
  ).toBe(200);
  expect((await get('bea', scope)).json().shared).toEqual([]);
  expect(
    (await send('alex', { id, expectedVersion: 4, action: 'share', share }))
      .statusCode,
  ).toBe(200);
  expect((await get('bea', scope)).json()).toEqual(before);
  expect(
    (await send('alex', { id, expectedVersion: 5, action: 'delete' }))
      .statusCode,
  ).toBe(200);
  expect((await get('bea', scope)).json().shared).toEqual([]);
});
it('cascades grants on either membership loss, including concurrent publication, without revival on rejoin', async () => {
  const { share, scope } = await household();
  const a = identities.alex!.id,
    b = identities.bea!.id;
  expect(
    (await send('bea', { ...entry, share: { ...share, recipientId: a } }))
      .statusCode,
  ).toBe(200);
  expect((await send('alex', { ...entry, share })).statusCode).toBe(200);
  const [race] = await Promise.all([
    send('alex', { ...entry, share }),
    store.removeMember(a, share.groupId, b),
  ]);
  expect([200, 404]).toContain(race.statusCode);
  expect((await get('bea', scope)).statusCode).toBe(404);
  await join(share.groupId, 'bea');
  for (const person of ['alex', 'bea'])
    expect((await get(person, scope)).json().shared).toEqual([]);
  expect((await get('bea')).json().entries[0].share).toBeNull();
});
