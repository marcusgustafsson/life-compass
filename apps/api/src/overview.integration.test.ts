import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from '../../../packages/database/src/migrate';
import { createGroupStore, withActor } from '@kompass/database/groups';
import { buildApp } from './app';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
const name = 'kompass_overview_' + randomUUID().replaceAll('-', '');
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
it('requires a server session and rejects malformed, missing and unrelated workspace IDs', async () => {
  expect((await app.inject('/api/overview')).statusCode).toBe(401);
  expect((await get('alex', '/api/overview/not-a-uuid')).statusCode).toBe(400);
  expect((await get('alex', '/api/overview/' + randomUUID())).statusCode).toBe(
    404,
  );
  expect(
    (await get('alex', '/api/overview/' + identities.bea!.personalWorkspaceId))
      .statusCode,
  ).toBe(404);
});
it('projects own personal and two group workspaces, with source labels and current roles/counts only', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const first = await store.create(a.id, 'Vännerna');
  const second = await store.create(b.id, 'Familjen');
  for (const [owner, g, recipient] of [
    [a, first, b],
    [b, second, a],
  ] as const) {
    const hash = randomUUID().replaceAll('-', '').repeat(2);
    await store.createInvitation(
      owner.id,
      g,
      recipient === a ? 'alex@example.test' : 'bea@example.test',
      hash,
    );
    await store.acceptInvitation(recipient.id, hash);
  }
  const response = await get('alex');
  expect(response.statusCode).toBe(200);
  const rows = response.json().workspaces;
  expect(rows).toHaveLength(3);
  expect(rows.find((w: { kind: string }) => w.kind === 'personal')).toEqual({
    id: a.personalWorkspaceId,
    kind: 'personal',
    name: null,
    role: 'owner',
    groupId: null,
    memberCount: 1,
  });
  expect(
    rows.find((w: { groupId: string }) => w.groupId === first),
  ).toMatchObject({ name: 'Vännerna', role: 'owner', memberCount: 2 });
  const shared = rows.find((w: { groupId: string }) => w.groupId === second);
  expect(shared).toMatchObject({
    name: 'Familjen',
    role: 'member',
    memberCount: 2,
  });
  expect(response.body).not.toContain(b.personalWorkspaceId);
  expect(response.body).not.toContain('bea@example.test');
  expect((await get('alex', '/api/overview/' + shared.id)).json()).toEqual({
    workspaces: [shared],
  });
  expect((await get('outsider', '/api/overview/' + shared.id)).statusCode).toBe(
    404,
  );
  const own = (await get('outsider')).json().workspaces;
  expect(own).toHaveLength(1);
  await store.transfer(b.id, second, a.id);
  expect(
    (await get('alex', '/api/overview/' + shared.id)).json().workspaces[0].role,
  ).toBe('owner');
  await store.removeMember(a.id, second, b.id);
  expect((await get('bea', '/api/overview/' + shared.id)).statusCode).toBe(404);
  expect((await get('bea')).body).not.toContain('Familjen');
  expect(
    (await get('alex', '/api/overview/' + shared.id)).json().workspaces[0]
      .memberCount,
  ).toBe(1);
  expect(
    (
      await withActor(runtime, b.id, (c) =>
        c.query('SELECT id FROM kompass.workspaces WHERE id=$1', [
          a.personalWorkspaceId,
        ]),
      )
    ).rows,
  ).toEqual([]);
  expect(
    (await runtime.query('SELECT * FROM kompass.workspaces')).rowCount,
  ).toBe(0);
});
