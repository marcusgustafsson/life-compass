import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { beforeAll, beforeEach, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from '../../../packages/database/src/migrate';
import { createGroupStore, withActor } from '@kompass/database/groups';
import { buildApp } from './app';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
const name = 'kompass_annual_' + randomUUID().replaceAll('-', '');
const origin = 'http://localhost:5173';
let testClient = 1,
  remoteAddress = '127.0.0.1';
beforeEach(() => {
  remoteAddress = '127.0.0.' + ++testClient;
});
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
  runtime = new pg.Pool({ connectionString: url.toString(), max: 3 });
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
    remoteAddress,
    headers: { cookie: identities[person]!.cookie },
  });
}

async function post(person: string, path: string, payload: object) {
  const cookie = identities[person]!.cookie;
  const session = await app.inject({
    url: '/api/session',
    headers: { cookie },
    remoteAddress,
  });
  return app.inject({
    method: 'POST',
    url: path,
    headers: { cookie, origin, 'x-csrf-token': session.json().csrfToken },
    remoteAddress,
    payload,
  });
}
const root = (person: string) =>
  '/api/workspaces/' + identities[person]!.personalWorkspaceId;
const plan = (theme: string) => ({
  timeZone: 'Europe/Stockholm',
  vision: 'Ett meningsfullt år',
  theme,
  priorities: 'Mer tid tillsammans',
  more: 'Återhämtning',
  less: 'Stress',
  quarters: [1, 2, 3, 4].map((quarter) => ({
    quarter,
    theme: 'Riktning ' + quarter,
    priorities: 'Tid för livet',
  })),
});
const goal = (type = 'qualitative') => ({
  type,
  title: 'Viktig riktning',
  description: 'En hållbar vardag',
  motivation: 'Tid för det viktiga',
  progressNote: '',
  areaId: null,
  status: 'planned',
  baseline: type === 'numeric' ? '100' : null,
  current: type === 'numeric' ? '75' : null,
  target: type === 'numeric' ? '50' : null,
  unit: type === 'numeric' ? 'enheter' : '',
});
it('creates unique independent plans per workspace/year and rejects stale edits and invalid time zones', async () => {
  const p = root('alex') + '/plans/2027';
  expect((await get('alex', p)).statusCode).toBe(200);
  expect((await get('alex', p)).json().plan).toBeNull();
  const created = await post('alex', p, plan('Lugnare'));
  expect(created.statusCode).toBe(200);
  expect(created.json().year).toBe(2027);
  expect((await post('alex', p, plan('Dubblett'))).statusCode).toBe(409);
  expect(
    (
      await post('alex', p + '/edit', {
        ...plan('Ny riktning'),
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await post('alex', p + '/edit', {
        ...plan('Föråldrad'),
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (await post('alex', root('alex') + '/plans/2028', plan('Nästa år')))
      .statusCode,
  ).toBe(200);
  expect((await get('alex', p)).json().plan.theme).toBe('Ny riktning');
  expect(
    (await get('bea', root('bea') + '/plans/2027')).json().plan,
  ).toBeNull();
  expect(
    (
      await post('alex', root('alex') + '/plans/2029', {
        ...plan('Fel zon'),
        timeZone: 'Not/AZone',
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (await post('alex', root('alex') + '/plans/1899', plan('För tidigt')))
      .statusCode,
  ).toBe(400);
});
it('isolates personal/group plans and denies foreign reads and writes at API and database boundaries', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    p = root('alex') + '/plans/2027';
  expect((await app.inject(p)).statusCode).toBe(401);
  expect((await get('bea', p)).statusCode).toBe(404);
  expect(
    (
      await post('bea', p + '/edit', {
        ...plan('Otillåtet'),
        expectedVersion: 2,
      })
    ).statusCode,
  ).toBe(404);
  const g = await store.create(a.id, 'Årsgruppen'),
    token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, g, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const workspace = (await store.list(a.id)).find(
    (x) => x.id === g,
  )!.workspaceId;
  const shared = '/api/workspaces/' + workspace + '/plans/2027';
  expect(
    (await post('bea', shared, plan('Vårt gemensamma år'))).statusCode,
  ).toBe(200);
  expect((await get('alex', shared)).json().plan.theme).toBe(
    'Vårt gemensamma år',
  );
  expect(
    await withActor(
      runtime,
      b.id,
      async (c) =>
        (
          await c.query(
            'SELECT * FROM kompass.annual_plans WHERE workspace_id=$1',
            [a.personalWorkspaceId],
          )
        ).rowCount,
    ),
  ).toBe(0);
  await store.removeMember(a.id, g, b.id);
  expect((await get('bea', shared)).statusCode).toBe(404);
  expect(
    (
      await post('bea', shared + '/edit', {
        ...plan('Efter borttagning'),
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(404);
});
it('validates goal types and same-workspace links, and advances every linked plan version on goal edits', async () => {
  const r = root('alex'),
    p = r + '/plans/2030',
    next = r + '/plans/2031';
  await post('alex', p, plan('Första planen'));
  await post('alex', next, plan('Andra planen'));
  const created = await post('alex', r + '/goals', goal('numeric'));
  expect(created.statusCode).toBe(200);
  const row = created.json();
  expect(row.progress.percent).toBe(50);
  expect(
    (await post('alex', r + '/goals', { ...goal('numeric'), target: '100' }))
      .statusCode,
  ).toBe(400);
  expect(
    (await post('alex', r + '/goals', { ...goal(), current: '1' })).statusCode,
  ).toBe(400);
  expect(
    (await post('alex', r + '/goals', { ...goal('numeric'), current: '1e5' }))
      .statusCode,
  ).toBe(400);
  expect(
    (
      await post('alex', p + '/goals', {
        goalId: row.id,
        attached: true,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await post('alex', next + '/goals', {
        goalId: row.id,
        attached: true,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(200);
  const edited = await post('alex', r + '/goals/' + row.id + '/edit', {
    ...goal('numeric'),
    current: '50',
    archived: false,
    expectedVersion: 1,
  });
  expect(edited.statusCode).toBe(200);
  expect(edited.json().progress.percent).toBe(100);
  expect((await get('alex', p)).json().plan.version).toBe(3);
  expect((await get('alex', next)).json().plan.version).toBe(3);
  expect(
    (
      await post('alex', r + '/goals/' + row.id + '/edit', {
        ...goal('numeric'),
        current: '60',
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(409);
  const foreign = (await post('bea', root('bea') + '/goals', goal())).json();
  expect(
    (
      await post('alex', p + '/goals', {
        goalId: foreign.id,
        attached: true,
        expectedVersion: 3,
      })
    ).statusCode,
  ).toBe(400);
  const planId = (await get('alex', p)).json().plan.id;
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query(
        'INSERT INTO kompass.annual_plan_goals(workspace_id,plan_id,goal_id) VALUES($1,$2,$3)',
        [identities.alex!.personalWorkspaceId, planId, foreign.id],
      ),
    ),
  ).rejects.toThrow(/foreign key/);
  const area = await post('bea', root('bea') + '/compass', {
    kind: 'area',
    title: 'Främmande område',
  });
  expect(
    (await post('alex', r + '/goals', { ...goal(), areaId: area.json().id }))
      .statusCode,
  ).toBe(400);
});

const milestone = (targetDate = '2032-03-15') => ({
  title: 'En viktig etapp',
  description: 'Tillsammans',
  successDefinition: 'Vi har tid för varandra',
  targetDate,
  areaId: null,
  goalId: null,
  assigneeId: null,
  status: 'planned',
});
it('validates milestone year and relationships, derives counts, and records completion/reopening with stale-write protection', async () => {
  const r = root('alex'),
    p = r + '/plans/2032';
  await post('alex', p, plan('Milstolpar'));
  const g = (await post('alex', r + '/goals', goal('milestone'))).json();
  await post('alex', p + '/goals', {
    goalId: g.id,
    attached: true,
    expectedVersion: 1,
  });
  expect(
    (await post('alex', p + '/milestones', milestone('2033-01-01'))).statusCode,
  ).toBe(400);
  expect(
    (
      await post('alex', p + '/milestones', {
        ...milestone(),
        assigneeId: identities.bea!.id,
      })
    ).statusCode,
  ).toBe(400);
  const m = await post('alex', p + '/milestones', {
    ...milestone(),
    goalId: g.id,
    assigneeId: identities.alex!.id,
  });
  expect(m.statusCode).toBe(200);
  expect(m.json().assigneeName).toBe('alex');
  expect(m.json().completedAt).toBeNull();
  const update = {
    ...milestone(),
    goalId: g.id,
    assigneeId: identities.alex!.id,
    archived: false,
    expectedVersion: 1,
    status: 'completed',
  };
  const done = await post(
    'alex',
    p + '/milestones/' + m.json().id + '/edit',
    update,
  );
  expect(done.statusCode).toBe(200);
  expect(done.json().completedAt).toMatch(/^20/);
  expect((await get('alex', p + '/milestones')).json().progress).toEqual({
    completed: 1,
    eligible: 1,
    paused: 0,
    percent: 100,
  });
  expect((await get('alex', p)).json().goals[0].progress.percent).toBe(100);
  expect((await get('alex', p)).json().goals[0].progress).toEqual({
    percent: 100,
    completed: 1,
    eligible: 1,
    paused: 0,
  });
  expect(
    (await post('alex', p + '/milestones/' + m.json().id + '/edit', update))
      .statusCode,
  ).toBe(409);
  const reopened = await post(
    'alex',
    p + '/milestones/' + m.json().id + '/edit',
    { ...update, status: 'paused', expectedVersion: 2 },
  );
  expect(reopened.json().completedAt).toBeNull();
  const paused = (await get('alex', p + '/milestones')).json();
  expect(paused.progress).toEqual({
    completed: 0,
    eligible: 0,
    paused: 1,
    percent: null,
  });
  expect(paused.quarters[0].paused).toBe(1);
  expect((await get('bea', p + '/milestones')).statusCode).toBe(404);
  const foreign = (await post('bea', root('bea') + '/goals', goal())).json();
  expect(
    (
      await post('alex', p + '/milestones', {
        ...milestone(),
        goalId: foreign.id,
      })
    ).statusCode,
  ).toBe(400);
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query('UPDATE kompass.milestones SET goal_id=$1 WHERE id=$2', [
        foreign.id,
        m.json().id,
      ]),
    ),
  ).rejects.toThrow(/foreign key/);
});
it('keeps departed assignee attribution but rejects new assignment and removed-member writes', async () => {
  const a = identities.alex!,
    b = identities.bea!;
  const group = await store.create(a.id, 'Etapper');
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, group, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const detail = await store.detail(a.id, group);
  const p = '/api/workspaces/' + detail!.workspaceId + '/plans/2033';
  await post('alex', p, plan('Gemensamt'));
  const row = (
    await post('alex', p + '/milestones', {
      ...milestone('2033-06-01'),
      assigneeId: b.id,
    })
  ).json();
  expect(row.assigneeName).toBe('bea');
  await store.removeMember(a.id, group, b.id);
  const read = (await get('alex', p + '/milestones')).json();
  expect(read.milestones[0].assigneeName).toBe('bea');
  expect(read.assignees.map((x: { id: string }) => x.id)).not.toContain(b.id);
  expect(
    (
      await post('alex', p + '/milestones', {
        ...milestone('2033-07-01'),
        assigneeId: b.id,
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await post('bea', p + '/milestones/' + row.id + '/edit', {
        ...milestone('2033-06-01'),
        assigneeId: b.id,
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(404);
  expect(
    (
      await post('alex', p + '/milestones/' + row.id + '/edit', {
        ...milestone('2033-06-01'),
        assigneeId: b.id,
        status: 'completed',
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(200);
});
