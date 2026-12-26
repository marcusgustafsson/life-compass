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
let migrationUrl: string;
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
  await migrateThrough(6);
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
  const oldPlan = await post(
    'alex',
    root('alex') + '/plans/2036',
    plan('Befintlig årsplan'),
  );
  expect(oldPlan.statusCode).toBe(200);
  await withActor(runtime, a.id, async (c) => {
    await c.query(
      "INSERT INTO kompass.goals(workspace_id,type,title,description,motivation,progress_note,status,unit) VALUES($1,'qualitative','Befintligt mål','','','','planned','')",
      [a.personalWorkspaceId],
    );
  });
  await migrateThrough(7);
  await withActor(runtime, a.id, async (c) => {
    await c.query(
      "INSERT INTO kompass.milestones(workspace_id,plan_id,plan_year,title,description,success_definition,target_date,status) VALUES($1,$2,2036,'En viktig etapp','Tillsammans','Vi har tid för varandra','2036-02-29','planned')",
      [a.personalWorkspaceId, oldPlan.json().id],
    );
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

it('records explicit review periods with immutable revisions and own contributions', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    group = await store.create(a.id, 'Uppföljning'),
    token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, group, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const w = (await store.detail(a.id, group))!.workspaceId,
    p = '/api/workspaces/' + w + '/plans/2026';
  await post('alex', p, plan('Ursprunglig riktning'));
  const contribution = {
    periodType: 'quarterly',
    periodIndex: 1,
    body: 'Min röst',
    expectedVersion: 0,
  };
  expect(
    (await post('alex', p + '/contributions', contribution)).statusCode,
  ).toBe(200);
  expect(
    (
      await post('bea', p + '/contributions', {
        ...contribution,
        body: 'En annan röst',
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (await post('alex', p + '/contributions', contribution)).statusCode,
  ).toBe(409);
  const input = {
    periodType: 'quarterly',
    periodIndex: 1,
    expectedPlanVersion: 3,
    conclusion: 'Värdefull tid',
    nextSteps: 'Fortsätta varsamt',
  };
  const captured = await post('alex', p + '/reviews', input);
  expect(captured.statusCode).toBe(200);
  const first = captured.json();
  expect(first.periodStart).toBe('2026-01-01');
  expect(first.periodEnd).toBe('2026-03-31');
  expect(first.recordedAt > '2026-04-01').toBe(true);
  expect(first.revision).toBe(1);
  expect(first.schemaVersion).toBe(1);
  expect(
    first.snapshot.contributions.map((c: { body: string }) => c.body).sort(),
  ).toEqual(['En annan röst', 'Min röst']);
  const contributionId = first.snapshot.contributions.find(
    (c: { authorId: string }) => c.authorId === a.id,
  ).id;
  expect(
    await withActor(
      runtime,
      b.id,
      async (c) =>
        (
          await c.query(
            'UPDATE kompass.annual_contributions SET body=$1 WHERE id=$2',
            ['Otillåtet', contributionId],
          )
        ).rowCount,
    ),
  ).toBe(0);
  await post('alex', p + '/edit', {
    ...plan('Ny riktning'),
    expectedVersion: 3,
  });
  await post('bea', p + '/contributions', {
    ...contribution,
    body: 'Senare röst',
    expectedVersion: 1,
  });
  expect((await post('alex', p + '/reviews', input)).statusCode).toBe(409);
  const second = await post('bea', p + '/reviews', {
    ...input,
    expectedPlanVersion: 5,
    conclusion: 'En korrigering',
  });
  expect(second.statusCode).toBe(200);
  expect(second.json().revision).toBe(2);
  const history = (await get('alex', p + '/reviews')).json();
  expect(
    history.reviews.find((x: { id: string }) => x.id === first.id),
  ).toEqual(first);
  const timeline = '/api/workspaces/' + w + '/history/2026';
  const recorded = await get('bea', timeline);
  expect(recorded.statusCode).toBe(200);
  expect(recorded.json()).toMatchObject([
    { kind: 'quarterly', theme: 'Ny riktning', revision: 2 },
    {
      kind: 'quarterly',
      theme: 'Ursprunglig riktning',
      revision: 1,
      conclusion: input.conclusion,
      nextSteps: input.nextSteps,
      start: '2026-01-01',
      end: '2026-03-31',
      quarter: 'Tid för livet',
    },
  ]);
  expect(recorded.body).not.toContain('Min röst');
  expect(second.json().snapshot.plan.theme).toBe('Ny riktning');
  expect(first.snapshot.plan.theme).toBe('Ursprunglig riktning');
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query('UPDATE kompass.annual_reviews SET snapshot=$1 WHERE id=$2', [
        '{}',
        first.id,
      ]),
    ),
  ).rejects.toThrow(/permission denied/);
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query('DELETE FROM kompass.annual_reviews WHERE id=$1', [first.id]),
    ),
  ).rejects.toThrow(/permission denied/);
  expect((await get('outsider', p + '/reviews')).statusCode).toBe(404);
  await store.removeMember(a.id, group, b.id);
  expect((await get('bea', p + '/reviews')).statusCode).toBe(404);
  expect((await get('bea', timeline)).statusCode).toBe(404);
  expect(
    (await post('bea', p + '/reviews', { ...input, expectedPlanVersion: 5 }))
      .statusCode,
  ).toBe(404);
  expect(
    (
      await post('alex', p + '/reviews', {
        ...input,
        periodIndex: 5,
        expectedPlanVersion: 5,
      })
    ).statusCode,
  ).toBe(400);
});
it('waits for a locked goal edit then rejects a stale review and preserves the captured version after later edits', async () => {
  const a = identities.alex!,
    p = root('alex') + '/plans/2034';
  await post('alex', p, plan('Samtidighet'));
  const g = (
    await post('alex', root('alex') + '/goals', goal('numeric'))
  ).json();
  await post('alex', p + '/goals', {
    goalId: g.id,
    attached: true,
    expectedVersion: 1,
  });
  const c = await runtime.connect();
  let capture: ReturnType<typeof post> | undefined;
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('kompass.user_id',$1,true)", [a.id]);
    await c.query('SELECT kompass.lock_content_workspace($1)', [
      a.personalWorkspaceId,
    ]);
    capture = post('alex', p + '/reviews', {
      periodType: 'annual',
      periodIndex: 1,
      expectedPlanVersion: 2,
      conclusion: 'Nu',
      nextSteps: '',
    });
    let waiting = false;
    for (let i = 0; i < 100; i++) {
      const rows = await admin.query(
        "SELECT 1 FROM pg_stat_activity WHERE datname=$1 AND wait_event_type='Lock' AND query LIKE '%lock_content_workspace%'",
        [name],
      );
      if (rows.rowCount) {
        waiting = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(waiting).toBe(true);
    await c.query(
      'UPDATE kompass.goals SET current=50,version=version+1 WHERE id=$1',
      [g.id],
    );
    await c.query(
      'UPDATE kompass.annual_plans SET version=version+1 WHERE workspace_id=$1 AND year=2034',
      [a.personalWorkspaceId],
    );
    await c.query('COMMIT');
    expect((await capture).statusCode).toBe(409);
  } finally {
    await c.query('ROLLBACK');
    c.release();
  }
  const input = {
    periodType: 'annual',
    periodIndex: 1,
    expectedPlanVersion: 3,
    conclusion: 'Färdigt',
    nextSteps: '',
  };
  const recorded = await post('alex', p + '/reviews', input);
  expect(recorded.statusCode).toBe(200);
  const row = recorded.json();
  expect(row.snapshot.goals[0].current).toBe('50.000');
  await post('alex', root('alex') + '/goals/' + g.id + '/edit', {
    ...goal('numeric'),
    current: '60',
    archived: false,
    expectedVersion: 2,
  });
  expect((await get('alex', p + '/reviews')).json().reviews[0]).toEqual(row);
});

it('projects only authorized annual summaries with truthful milestone counts and latest recorded review', async () => {
  const p = root('alex') + '/plans/2035';
  await post('alex', p, plan('Synlig årsöversikt'));
  await post('alex', p + '/milestones', {
    ...milestone('2035-02-01'),
    status: 'completed',
  });
  await post('alex', p + '/reviews', {
    periodType: 'monthly',
    periodIndex: 2,
    expectedPlanVersion: 2,
    conclusion: 'Privat slutsats',
    nextSteps: '',
  });
  const summary = await get('alex', root('alex') + '/annual-summary');
  expect(summary.statusCode).toBe(200);
  const row = summary
    .json()
    .plans.find((p: { year: number }) => p.year === 2035);
  expect(row.theme).toBe('Synlig årsöversikt');
  expect(row.progress).toEqual({
    completed: 1,
    eligible: 1,
    paused: 0,
    percent: 100,
  });
  expect(row.lastReview.periodEnd).toBe('2035-02-28');
  expect(JSON.stringify(summary.json())).not.toContain('Privat slutsats');
  expect((await get('bea', root('alex') + '/annual-summary')).statusCode).toBe(
    404,
  );
  expect(
    JSON.stringify((await get('bea', root('bea') + '/annual-summary')).json()),
  ).not.toContain('Synlig årsöversikt');
});

it('preserves plans, goals and milestones when upgrading through the annual migrations', async () => {
  const p = root('alex') + '/plans/2036';
  expect((await get('alex', p)).json().plan.theme).toBe('Befintlig årsplan');
  expect(
    (await get('alex', root('alex') + '/goals'))
      .json()
      .goals.some((g: { title: string }) => g.title === 'Befintligt mål'),
  ).toBe(true);
  expect(
    (await get('alex', p + '/milestones')).json().milestones[0].targetDate,
  ).toBe('2036-02-29');
  expect((await get('alex', p + '/reviews')).json().reviews).toEqual([]);
});
it('returns one authorized annual view whose plan version, goal state, milestones and contributions match', async () => {
  const p = root('alex') + '/plans/2037';
  await post('alex', p, plan('Samlat läge'));
  await post('alex', p + '/milestones', {
    ...milestone('2037-01-03'),
    status: 'completed',
  });
  await post('alex', p + '/contributions', {
    periodType: 'annual',
    periodIndex: 1,
    body: 'Aktuell reflektion',
    expectedVersion: 0,
  });
  const view = await get('alex', p + '/view');
  expect(view.statusCode).toBe(200);
  expect(view.json().plan.version).toBe(3);
  expect(view.json().milestoneData.progress.completed).toBe(1);
  expect(view.json().reviewData.contributions[0].body).toBe(
    'Aktuell reflektion',
  );
  expect((await get('bea', p + '/view')).statusCode).toBe(404);
});

it('isolates undated dreams, active ideas, links and transactional goal conversion', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    g = await store.create(a.id, 'Våra drömmar'),
    token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, g, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const w = (await store.detail(a.id, g))!.workspaceId,
    path = '/api/workspaces/' + w,
    dreams = path + '/dreams';
  const input = {
    id: randomUUID(),
    title: 'Bo nära havet',
    motivation: 'Tid vid vattnet',
    savingsId: null,
    goalId: null,
  };
  const saved = await post('alex', dreams, input);
  expect(saved.statusCode).toBe(200);
  expect(saved.json()).toMatchObject({ ...input, version: 1, archived: false });
  expect((await post('bea', dreams, input)).json()).toEqual(saved.json());
  expect(
    (await post('alex', dreams, { ...input, title: '   ' })).statusCode,
  ).toBe(400);
  expect((await get('bea', dreams)).json().dreams).toEqual([saved.json()]);
  const privateGoal = (
    await post('alex', root('alex') + '/goals', goal())
  ).json();
  const savingsId = randomUUID();
  await withActor(runtime, a.id, async (c) => {
    await c.query(
      "INSERT INTO kompass.savings_plans(id,workspace_id,title,note,currency,amount,start_month,initial_payload) VALUES($1,$2,'Stuga','Hemlig summa','SEK',120,'2027-01','{}')",
      [savingsId, w],
    );
  });
  for (const [url, refs] of [
    [dreams, { goalId: privateGoal.id }],
    [root('alex') + '/dreams', { savingsId }],
  ] as const)
    expect(
      (await post('alex', url, { ...input, ...refs, id: randomUUID() }))
        .statusCode,
    ).toBe(400);
  expect((await get('alex', dreams)).body).not.toContain('Hemlig summa');
  const resource = dreams + '/' + input.id;
  const results = await Promise.all(
    ['alex', 'bea'].map((person) =>
      post(person, resource + '/goal', { expectedVersion: 1 }),
    ),
  );
  expect(results.map((x) => x.statusCode).sort()).toEqual([200, 409]);
  const view = (await get('alex', dreams)).json();
  expect(view.goals).toEqual([
    { id: view.dreams[0].goalId, title: input.title, archived: false },
  ]);
  expect(
    (await post('alex', resource + '/goal', { expectedVersion: 2 })).statusCode,
  ).toBe(409);
  const edit = {
    title: input.title,
    motivation: 'Nära naturen',
    archived: true,
    goalId: view.goals[0].id,
    savingsId,
    expectedVersion: 2,
  };
  expect((await post('bea', resource + '/edit', edit)).json()).toMatchObject({
    savingsId,
    archived: true,
    version: 3,
  });
  expect((await post('bea', resource + '/edit', edit)).statusCode).toBe(409);
  expect((await get('alex', path + '/annual-ideas')).json()).toEqual([]);
  const vision = (
    await post('alex', path + '/compass', {
      kind: 'vision',
      title: 'Vår familj',
    })
  ).json();
  expect((await get('alex', path + '/annual-ideas')).json()).toEqual([
    { kind: 'vision', text: vision.title, goalId: null, context: null },
  ]);
  expect(
    (await get('alex', root('alex') + '/annual-ideas')).body,
  ).not.toContain('Vår familj');
  await store.removeMember(a.id, g, b.id);
  for (const person of ['outsider', 'bea']) {
    for (const url of [dreams, path + '/annual-ideas', path + '/history/2027'])
      expect((await get(person, url)).statusCode).toBe(404);
    expect(
      (await post(person, resource + '/edit', { ...edit, expectedVersion: 3 }))
        .statusCode,
    ).toBe(404);
  }
  await withActor(runtime, b.id, async (c) => {
    expect(
      (await c.query('SELECT * FROM kompass.dreams WHERE workspace_id=$1', [w]))
        .rows,
    ).toEqual([]);
  });
});
