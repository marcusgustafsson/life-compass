import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { beforeAll, beforeEach, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from '../../../packages/database/src/migrate';
import { createGroupStore, withActor } from '@kompass/database/groups';
import { buildApp } from './app';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
const name = 'kompass_goal_history_' + randomUUID().replaceAll('-', '');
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
let migrationUrl: string;
let legacyGoal: string;
async function migrateThrough(lastIndex: number) {
  const folder = await mkdtemp(join(tmpdir(), 'kompass-pre-annual-'));
  try {
    await cp('packages/database/migrations', folder, { recursive: true });
    const path = join(folder, 'meta/_journal.json'),
      journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.filter(
      (e: { idx: number }) => e.idx <= lastIndex,
    );
    await writeFile(path, JSON.stringify(journal));
    await migrateDatabase(migrationUrl, { migrationsFolder: folder });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
beforeAll(async () => {
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  migrationUrl = url.toString();
  await migrateThrough(8);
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
  const a = identities.alex!;
  const oldPlan = (
    await post('alex', root('alex') + '/plans/2036', plan('Äldre årsplan'))
  ).json();
  legacyGoal = await withActor(runtime, a.id, async (c) => {
    const row = (
      await c.query(
        "INSERT INTO kompass.goals(workspace_id,type,title,description,motivation,progress_note,status,baseline,current,target,unit) VALUES($1,'numeric','Äldre mål','','','','planned',0,50,100,'steg') RETURNING id",
        [a.personalWorkspaceId],
      )
    ).rows[0];
    const snapshot = {
      plan: oldPlan,
      goals: [
        {
          id: row.id,
          workspaceId: a.personalWorkspaceId,
          ...goal('numeric'),
          baseline: '0.000',
          current: '50.000',
          target: '100.000',
          unit: 'steg',
          title: 'Äldre mål',
          archived: false,
          version: 1,
          progress: { percent: 50 },
        },
      ],
      milestones: [],
      contributions: [],
      conclusion: 'Äldre snapshot',
      nextSteps: '',
      asOf: '2026-12-20',
    };
    await c.query(
      "INSERT INTO kompass.annual_reviews(workspace_id,plan_id,period_type,period_index,period_start,period_end,revision,author_name,schema_version,snapshot) VALUES($1,$2,'annual',1,'2036-01-01','2036-12-31',1,'alex',1,$3)",
      [a.personalWorkspaceId, oldPlan.id, JSON.stringify(snapshot)],
    );
    return row.id as string;
  });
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

const money = () => ({
  ...goal('numeric'),
  type: 'financial',
  baseline: '0.00',
  current: '25.50',
  target: '100.00',
  unit: '',
  currency: 'SEK',
  startDate: '2027-01-01',
  targetDate: '2027-12-31',
  assigneeId: null,
  periodStart: null,
  periodEnd: null,
  currentCount: null,
  targetCount: null,
});
const frequency = () => ({
  ...goal(),
  type: 'frequency',
  currency: null,
  periodStart: '2027-01-01',
  periodEnd: '2027-01-31',
  currentCount: 2,
  targetCount: 4,
  startDate: null,
  targetDate: null,
  assigneeId: null,
});
it('preserves older reviews and adds truthful imported baseline history', async () => {
  const p = root('alex'),
    history = await get('alex', p + '/goals/' + legacyGoal + '/history');
  expect(history.statusCode).toBe(200);
  const row = history.json().events[0];
  expect(row.kind).toBe('imported_baseline');
  expect(row.authorId).toBeNull();
  expect(row.snapshot.title).toBe('Äldre mål');
  expect(row.snapshot.progress.percent).toBe(50);
  expect(history.json().events).toHaveLength(1);
  const reviews = await get('alex', p + '/plans/2036/reviews');
  expect(reviews.statusCode).toBe(200);
  expect(reviews.json().reviews[0].snapshot.goals[0].title).toBe('Äldre mål');
  expect(reviews.json().reviews[0].snapshot.conclusion).toBe('Äldre snapshot');
});
it('records financial/frequency updates atomically with exact values, ownership and linked-plan versions', async () => {
  const p = root('alex');
  const made = await post('alex', p + '/goals', money());
  expect(made.statusCode).toBe(200);
  const g = made.json();
  expect(g.currency).toBe('SEK');
  expect(g.progress.percent).toBe(25.5);
  expect(g.current).toBe('25.50');
  const created = (await get('alex', p + '/goals/' + g.id + '/history')).json()
    .events[0];
  expect(created.kind).toBe('created');
  expect(created.snapshot.currency).toBe('SEK');
  await post('alex', p + '/plans/2027', plan('Första'));
  await post('alex', p + '/plans/2028', plan('Andra'));
  for (const year of [2027, 2028])
    await post('alex', p + '/plans/' + year + '/goals', {
      goalId: g.id,
      attached: true,
      expectedVersion: 1,
    });
  const edit = await post('alex', p + '/goals/' + g.id + '/edit', {
    ...money(),
    current: '70.00',
    assigneeId: identities.alex!.id,
    archived: false,
    expectedVersion: 1,
    updateReason: 'Manuell uppdatering',
  });
  expect(edit.statusCode).toBe(200);
  expect(edit.json().assigneeName).toBe('alex');
  for (const year of [2027, 2028])
    expect((await get('alex', p + '/plans/' + year)).json().plan.version).toBe(
      3,
    );
  const history = (await get('alex', p + '/goals/' + g.id + '/history')).json();
  expect(history.events).toHaveLength(2);
  expect(history.events[0].reason).toBe('Manuell uppdatering');
  expect(history.events[1]).toEqual(created);
  expect(
    (
      await post('alex', p + '/goals/' + g.id + '/edit', {
        ...money(),
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (await get('alex', p + '/goals/' + g.id + '/history')).json().events,
  ).toHaveLength(2);
  const f = await post('alex', p + '/goals', frequency());
  expect(f.statusCode).toBe(200);
  expect(f.json().progress.percent).toBe(50);
  expect(f.json().periodEnd).toBe('2027-01-31');
  for (const body of [
    { ...money(), current: '1.001' },
    { ...money(), currency: 'sek' },
    { ...money(), targetDate: '2026-12-31' },
    { ...frequency(), targetCount: 0 },
    { ...frequency(), currentCount: -1 },
    { ...frequency(), periodEnd: '2026-12-31' },
    { ...goal(), currency: 'SEK' },
  ])
    expect((await post('alex', p + '/goals', body)).statusCode).toBe(400);
  expect(
    (
      await post('alex', p + '/goals', {
        ...money(),
        assigneeId: identities.bea!.id,
      })
    ).statusCode,
  ).toBe(400);
  expect((await get('bea', p + '/goals/' + g.id + '/history')).statusCode).toBe(
    404,
  );
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query('UPDATE kompass.goal_events SET reason=$1 WHERE id=$2', [
        'Otillåtet',
        created.id,
      ]),
    ),
  ).rejects.toThrow(/permission denied/);
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query('DELETE FROM kompass.goal_events WHERE id=$1', [created.id]),
    ),
  ).rejects.toThrow(/permission denied/);
});
it('captures milestone-derived progress and keeps departed goal assignees without admitting new assignments', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    group = await store.create(a.id, 'Målhistorik'),
    token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, group, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const w = (await store.detail(a.id, group))!.workspaceId,
    p = '/api/workspaces/' + w;
  const g = (
    await post('alex', p + '/goals', { ...goal('milestone'), assigneeId: b.id })
  ).json();
  expect(g.assigneeName).toBe('bea');
  await post('alex', p + '/plans/2027', plan('År'));
  const m = await post('bea', p + '/plans/2027/milestones', {
    title: 'Etapp',
    description: '',
    successDefinition: '',
    targetDate: '2027-03-01',
    areaId: null,
    goalId: g.id,
    assigneeId: null,
    status: 'completed',
  });
  expect(m.statusCode).toBe(200);
  const history = (await get('alex', p + '/goals/' + g.id + '/history')).json();
  expect(history.events[0].kind).toBe('milestone_progress');
  expect(history.events[0].snapshot.progress.percent).toBe(100);
  const first = history.events[0];
  await post('alex', p + '/plans/2027/milestones/' + m.json().id + '/edit', {
    ...m.json(),
    status: 'paused',
    archived: false,
    expectedVersion: 1,
  });
  const next = (await get('alex', p + '/goals/' + g.id + '/history')).json();
  expect(next.events[0].snapshot.progress.percent).toBeNull();
  expect(next.events.find((x: { id: string }) => x.id === first.id)).toEqual(
    first,
  );
  await store.removeMember(a.id, group, b.id);
  expect((await get('bea', p + '/goals/' + g.id + '/history')).statusCode).toBe(
    404,
  );
  expect(
    (await post('alex', p + '/goals', { ...goal(), assigneeId: b.id }))
      .statusCode,
  ).toBe(400);
  expect(
    (
      await post('alex', p + '/goals/' + g.id + '/edit', {
        ...goal('milestone'),
        assigneeId: b.id,
        archived: false,
        expectedVersion: g.version,
      })
    ).statusCode,
  ).toBe(200);
});
it('pages history without overlap and rejects a cursor from another goal', async () => {
  const p = root('alex'),
    g = (await post('alex', p + '/goals', goal())).json();
  for (let version = 1; version <= 51; version++) {
    remoteAddress = '127.0.1.' + version;
    const changed = await post('alex', p + '/goals/' + g.id + '/edit', {
      ...goal(),
      progressNote: 'Reflektion ' + version,
      archived: false,
      expectedVersion: version,
    });
    expect(changed.statusCode).toBe(200);
  }
  const first = (await get('alex', p + '/goals/' + g.id + '/history')).json();
  expect(first.events).toHaveLength(50);
  expect(first.nextCursor).toBeTruthy();
  const second = (
    await get(
      'alex',
      p + '/goals/' + g.id + '/history?before=' + first.nextCursor,
    )
  ).json();
  expect(second.events).toHaveLength(2);
  expect(second.nextCursor).toBeNull();
  expect(
    new Set([...first.events, ...second.events].map((x) => x.id)).size,
  ).toBe(52);
  expect(
    (
      await get(
        'alex',
        p + '/goals/' + legacyGoal + '/history?before=' + first.nextCursor,
      )
    ).statusCode,
  ).toBe(400);
});

it('does not coerce JSON counts or null optional fields at the HTTP validation boundary', async () => {
  const p = root('alex') + '/goals';
  expect(
    (await post('alex', p, { ...frequency(), targetCount: '4' })).statusCode,
  ).toBe(400);
  expect((await post('alex', p, money())).statusCode).toBe(200);
});
it('returns only authorized goals, area choices and current assignees without requiring an annual plan', async () => {
  const p = root('alex') + '/goals/view',
    view = await get('alex', p);
  expect(view.statusCode).toBe(200);
  expect(view.json().assignees.map((x: { id: string }) => x.id)).toEqual([
    identities.alex!.id,
  ]);
  expect(
    view.json().goals.some((g: { id: string }) => g.id === legacyGoal),
  ).toBe(true);
  expect((await get('bea', p)).statusCode).toBe(404);
});

it('records derived history for canonical UUIDs on uppercase milestone create and relink', async () => {
  const p = root('bea');
  await post('bea', p + '/plans/2029', plan('Canonical history'));
  const first = (await post('bea', p + '/goals', goal('milestone'))).json();
  const second = (await post('bea', p + '/goals', goal('milestone'))).json();
  const made = await post('bea', p + '/plans/2029/milestones', {
    title: 'Etapp',
    description: '',
    successDefinition: '',
    targetDate: '2029-03-01',
    areaId: null,
    goalId: first.id.toUpperCase(),
    assigneeId: null,
    status: 'completed',
  });
  expect(made.statusCode).toBe(200);
  const created = (
    await get('bea', p + '/goals/' + first.id + '/history')
  ).json();
  expect(created.events[0].kind).toBe('milestone_progress');
  expect(created.events[0].snapshot.progress.percent).toBe(100);
  const moved = await post(
    'bea',
    p + '/plans/2029/milestones/' + made.json().id + '/edit',
    {
      ...made.json(),
      goalId: second.id.toUpperCase(),
      expectedVersion: 1,
    },
  );
  expect(moved.statusCode).toBe(200);
  const next = (
    await get('bea', p + '/goals/' + second.id + '/history')
  ).json();
  expect(next.events[0].kind).toBe('milestone_progress');
  expect(next.events[0].snapshot.progress.percent).toBe(100);
  const previous = (
    await get('bea', p + '/goals/' + first.id + '/history')
  ).json();
  expect(previous.events).toHaveLength(3);
  expect(previous.events[0].snapshot.progress.percent).toBeNull();
});
it('preserves both task filters on the provider callback and marks the session change', async () => {
  const oidcApp = buildApp({
    probe: async () => {},
    accounts: {
      pool: runtime,
      config: {
        mode: 'development',
        origin,
        secret: 'fictional-secret-at-least-32-characters',
      },
      provider: {
        async begin(returnTo) {
          return {
            url: 'https://provider.example.test/authorize',
            flow: {
              returnTo,
              verifier: 'fixture',
              state: 'fixture',
              nonce: 'fixture',
              createdAt: Date.now(),
            },
          };
        },
        async complete() {
          return {
            identity: {
              issuer: 'https://provider.example.test',
              subject: 'fixture',
              email: 'callback@example.test',
              emailVerified: true,
              displayName: 'Callback',
            },
            expiresAt: Date.now() + 300000,
          };
        },
        logoutUrl: () => '/account',
      },
    },
  });
  try {
    const path =
      '/workspaces/' +
      identities.alex!.personalWorkspaceId +
      '/tasks?project=' +
      randomUUID() +
      '&goal=' +
      randomUUID();
    const start = await oidcApp.inject(
      '/auth/start?returnTo=' + encodeURIComponent(path),
    );
    const cookie = String(start.headers['set-cookie']).split(';')[0]!;
    const callback = await oidcApp.inject({
      url: '/auth/callback?code=fixture&state=fixture',
      headers: { cookie },
    });
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe(path + '&auth=changed');
    const signed = String(callback.headers['set-cookie']).split(';')[0]!;
    expect(
      (
        await oidcApp.inject({
          url: '/api/session',
          headers: { cookie: signed },
        })
      ).json().user.email,
    ).toBe('callback@example.test');
  } finally {
    await oidcApp.close();
  }
});
