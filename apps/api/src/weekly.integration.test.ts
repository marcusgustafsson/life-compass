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
const name = 'kompass_weekly_' + randomUUID().replaceAll('-', '');
const origin = 'http://localhost:5173';
const week = '2026-12-28';
let runtime: pg.Pool,
  app: ReturnType<typeof buildApp>,
  groups: ReturnType<typeof createGroupStore>;
let remoteAddress = '127.0.0.1',
  nextAddress = 1;
const identities: Record<
  string,
  { id: string; personalWorkspaceId: string; cookie: string }
> = {};
let beforeUpgrade: unknown, oldContribution: unknown, oldReview: unknown;
const previousGuides = [
  'checkin',
  'calendar',
  'priorities',
  'responsibilities',
].map((step, i) => ({
  step,
  week: ['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'][i]!,
  version: 3 + i,
}));
let upgradedGroup: string, upgradedPlan: unknown;

beforeEach(() => {
  remoteAddress = '127.0.0.' + ++nextAddress;
});
const root = (w: string) => '/api/workspaces/' + w;
const endpoint = (w: string, date = week) => root(w) + '/weekly/' + date;
const blank = () => ({
  expectedVersion: 0,
  reflection: '',
  focus: '',
  recovery: '',
  priorities: [] as ReturnType<typeof priority>[],
});
const priority = (title = 'Vara närvarande') => ({
  id: randomUUID(),
  title,
  why: 'Tid för det viktiga',
  areaId: null as string | null,
  roleId: null as string | null,
  valueId: null as string | null,
  goalId: null as string | null,
});
async function post(person: string, path: string, body: object) {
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
    payload: body,
    remoteAddress,
  });
}
const get = (person: string, path: string) =>
  app.inject({
    url: path,
    headers: { cookie: identities[person]!.cookie },
    remoteAddress,
  });
async function shared(label: string, member = false) {
  const group = await groups.create(identities.alex!.id, label);
  const id = (await groups.detail(identities.alex!.id, group))!.workspaceId;
  if (member) {
    const token = randomUUID().replaceAll('-', '').repeat(2);
    await groups.createInvitation(
      identities.alex!.id,
      group,
      'bea@example.test',
      token,
    );
    await groups.acceptInvitation(identities.bea!.id, token);
  }
  return { group, id };
}
async function save(w: string, body = blank(), person = 'alex', date = week) {
  const result = await post(person, endpoint(w, date), body);
  expect(result.statusCode, result.body).toBe(200);
  return result.json();
}
async function item(w: string, kind: string, title: string) {
  const response = await post('alex', root(w) + '/compass', { kind, title });
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}
async function legacySnapshot() {
  return withActor(runtime, identities.alex!.id, async (c) => {
    const result: Record<string, unknown> = {};
    for (const table of [
      'goals',
      'tasks',
      'calendar_events',
      'recurrence_series',
      'recurrence_occurrences',
      'recurrence_requests',
    ])
      result[table] = (
        await c.query(
          `SELECT row_to_json(t) AS row FROM kompass.${table} t WHERE workspace_id=$1`,
          [identities.alex!.personalWorkspaceId],
        )
      ).rows;
    return result;
  });
}
beforeAll(async () => {
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  const migrationUrl = url.toString();
  const folder = await mkdtemp(join(tmpdir(), 'kompass-pre-weekly-'));
  try {
    await cp('packages/database/migrations', folder, { recursive: true });
    const path = join(folder, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 13,
    );
    await writeFile(path, JSON.stringify(journal));
    await migrateDatabase(migrationUrl, { migrationsFolder: folder });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtime = new pg.Pool({ connectionString: url.toString(), max: 4 });
  groups = createGroupStore(runtime);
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
    const initial = await app.inject('/api/session');
    const cookie = String(initial.headers['set-cookie']).split(';')[0]!;
    const login = await app.inject({
      method: 'POST',
      url: '/api/development/accounts',
      headers: { cookie, origin, 'x-csrf-token': initial.json().csrfToken },
      payload: { email: person + '@example.test', displayName: person },
    });
    expect(login.statusCode).toBe(200);
    const signed = String(login.headers['set-cookie']).split(';')[0]!;
    const session = (
      await app.inject({ url: '/api/session', headers: { cookie: signed } })
    ).json();
    identities[person] = { ...session.user, cookie: signed };
  }
  await withActor(runtime, identities.alex!.id, async (c) => {
    const w = identities.alex!.personalWorkspaceId;
    const goal = (
      await c.query(
        "INSERT INTO kompass.goals(workspace_id,type,title,description,motivation,progress_note,status,unit) VALUES($1,'qualitative','Befintlig riktning','','','','planned','') RETURNING id",
        [w],
      )
    ).rows[0].id;
    const task = (
      await c.query(
        "INSERT INTO kompass.tasks(workspace_id,title,description,priority,status,planned_date,goal_id,checklist) VALUES($1,'Befintlig uppgift','','normal','planned','2090-01-03',$2,$3) RETURNING id",
        [
          w,
          goal,
          JSON.stringify([
            { id: randomUUID(), text: 'Behåll mig', done: true },
          ]),
        ],
      )
    ).rows[0].id;
    await c.query(
      "INSERT INTO kompass.calendar_events(workspace_id,title,description,location,category,kind,start_date,end_date) VALUES($1,'Befintlig händelse','','','activity','all_day','2090-01-03','2090-01-04')",
      [w],
    );
    const series = (
      await c.query(
        "INSERT INTO kompass.recurrence_series(workspace_id,kind,template,frequency,cadence_interval,start_date,until_date) VALUES($1,'task',$2,'daily',1,'2090-01-03','2090-01-03') RETURNING id",
        [
          w,
          JSON.stringify({
            title: 'Befintlig serie',
            plannedDate: '2090-01-03',
            goalId: goal,
          }),
        ],
      )
    ).rows[0].id;
    await c.query(
      "INSERT INTO kompass.recurrence_occurrences(workspace_id,series_id,kind,generation,scheduled_date,task_id,baseline_version) VALUES($1,$2,'task',1,'2090-01-03',$3,1)",
      [w, series, task],
    );
    await c.query(
      'INSERT INTO kompass.recurrence_requests(workspace_id,request_id,series_id,payload) VALUES($1,$2,$3,$4)',
      [w, randomUUID(), series, JSON.stringify({ legacy: true })],
    );
  });
  beforeUpgrade = await legacySnapshot();
  const preGuide = await mkdtemp(join(tmpdir(), 'kompass-pre-guide-'));
  try {
    await cp('packages/database/migrations', preGuide, { recursive: true });
    const path = join(preGuide, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 26,
    );
    await writeFile(path, JSON.stringify(journal));
    await migrateDatabase(migrationUrl, { migrationsFolder: preGuide });
  } finally {
    await rm(preGuide, { recursive: true, force: true });
  }
  upgradedGroup = (await shared('Före veckostunden')).id;
  upgradedPlan = await save(
    upgradedGroup,
    {
      ...blank(),
      focus: 'Bevara',
      priorities: [priority()],
    },
    'alex',
    reviewWeek,
  );
  const old = reviewEndpoint(upgradedGroup);
  oldContribution = (
    await post('alex', old + '/contribution', {
      body: 'Ord före uppgraderingen',
      expectedVersion: 0,
    })
  ).json();
  const preview = await reviewPreview(upgradedGroup);
  const review = await post('alex', old + '/reviews', {
    ...reviewNotes,
    expectedContext: preview.expectedContext,
    requestId: randomUUID(),
  });
  expect(review.statusCode).toBe(200);
  oldReview = review.json();
  const preAgreement = await mkdtemp(join(tmpdir(), 'kompass-pre-agreement-'));
  try {
    await cp('packages/database/migrations', preAgreement, { recursive: true });
    const file = join(preAgreement, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(file, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 31,
    );
    await writeFile(file, JSON.stringify(journal));
    await migrateDatabase(migrationUrl, { migrationsFolder: preAgreement });
  } finally {
    await rm(preAgreement, { recursive: true, force: true });
  }
  for (const previous of previousGuides) {
    const plan = await save(upgradedGroup, blank(), 'alex', previous.week);
    await withActor(runtime, identities.alex!.id, async (c) => {
      await c.query(
        'INSERT INTO kompass.weekly_guides(workspace_id,plan_id) VALUES($1,$2)',
        [upgradedGroup, plan.id],
      );
      await c.query(
        'UPDATE kompass.weekly_guides SET step=$3,version=$4 WHERE workspace_id=$1 AND plan_id=$2',
        [upgradedGroup, plan.id, previous.step, previous.version],
      );
    });
  }
  await migrateDatabase(migrationUrl);
  await migrateDatabase(migrationUrl);
});
afterAll(async () => {
  await app?.close();
  await runtime?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});

it('upgrades 13 to 14 without changing recurrence or existing planning rows', async () => {
  expect(await legacySnapshot()).toEqual(beforeUpgrade);
  expect(
    (
      await runtime.query(
        "SELECT to_regclass('kompass.weekly_plans') AS relation",
      )
    ).rows[0].relation,
  ).toBe('kompass.weekly_plans');
});
it('reads an empty authorized week without creating a plan or requiring annual direction', async () => {
  const w = identities.bea!.personalWorkspaceId;
  const response = await get('bea', endpoint(w));
  expect(response.statusCode, response.body).toBe(200);
  expect(response.json()).toMatchObject({
    plan: null,
    contributions: [],
    directionPlans: [],
    schedule: { events: [], tasks: [], milestones: [] },
    overlaps: { total: 0, pairs: [] },
  });
  const context = await get('bea', root(w) + '/weekly/context');
  expect(context.statusCode).toBe(200);
  expect(context.json().currentWeek).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(
    await withActor(
      runtime,
      identities.bea!.id,
      async (c) =>
        (
          await c.query(
            'SELECT count(*)::int AS n FROM kompass.weekly_plans WHERE workspace_id=$1',
            [w],
          )
        ).rows[0].n,
    ),
  ).toBe(0);
  expect((await get('bea', endpoint(w, '2027-01-01'))).statusCode).toBe(400);
});
it('creates and edits private priorities with optimistic versions and adjacent-week isolation', async () => {
  const w = identities.bea!.personalWorkspaceId;
  const input = {
    ...blank(),
    recovery: 'En lugn kväll',
    priorities: [priority(), priority('Vänner')],
  };
  const plan = await save(w, input, 'bea');
  expect(plan).toMatchObject({
    weekStart: week,
    workspaceId: w,
    version: 1,
    recovery: input.recovery,
  });
  const edited = await save(
    w,
    {
      ...input,
      expectedVersion: 1,
      priorities: [...input.priorities].reverse(),
    },
    'bea',
  );
  expect(edited.priorities.map((p: { id: string }) => p.id)).toEqual(
    input.priorities.map((p) => p.id).reverse(),
  );
  expect(
    (await post('bea', endpoint(w), { ...input, expectedVersion: 1 }))
      .statusCode,
  ).toBe(409);
  expect((await get('bea', endpoint(w, '2026-12-21'))).json().plan).toBeNull();
  expect((await get('bea', endpoint(w, '2027-01-04'))).json().plan).toBeNull();
  expect((await get('outsider', endpoint(w))).statusCode).toBe(404);
  expect((await post('alex', endpoint(w), blank())).statusCode).toBe(404);
});
it('preserves unchanged historical links through reorder while rejecting new archived, wrong-kind and foreign links', async () => {
  const { id: w } = await shared('Historiska prioriteringar');
  const area = await item(w, 'area', 'Hälsa'),
    role = await item(w, 'role', 'Vän');
  const foreign = await item(
    identities.alex!.personalWorkspaceId,
    'area',
    'Privat område',
  );
  const first = { ...priority(), areaId: area.id, roleId: role.id },
    second = priority('Läsa');
  await save(w, { ...blank(), priorities: [first, second] });
  await post('alex', root(w) + '/compass/' + area.id, {
    ...area,
    archived: true,
    expectedVersion: 1,
  });
  const reordered = await save(w, {
    ...blank(),
    expectedVersion: 1,
    priorities: [second, first],
  });
  expect(reordered.priorities[1]).toMatchObject({
    id: first.id,
    areaTitle: 'Hälsa',
    roleTitle: 'Vän',
  });
  for (const linked of [
    { ...priority(), areaId: area.id },
    { ...priority(), areaId: role.id },
    { ...priority(), areaId: foreign.id },
  ])
    expect(
      (
        await post('alex', endpoint(w), {
          ...blank(),
          expectedVersion: 2,
          priorities: [linked],
        })
      ).statusCode,
    ).toBe(400);
  expect((await get('alex', endpoint(w))).json().plan.version).toBe(2);
  await save(w, { ...blank(), expectedVersion: 2, priorities: [second] });
  expect((await get('alex', endpoint(w))).json().plan.priorities).toHaveLength(
    1,
  );
});
it('collaborates on a group plan while each member owns their contribution and loses access on removal', async () => {
  const { id: w, group } = await shared('Gemensam vecka', true);
  await save(w);
  await save(
    w,
    { ...blank(), expectedVersion: 1, focus: 'Tillsammans' },
    'bea',
  );
  const a = await post('alex', endpoint(w) + '/contribution', {
    body: 'Min tanke',
    expectedVersion: 0,
  });
  const b = await post('bea', endpoint(w) + '/contribution', {
    body: 'Min andra tanke',
    expectedVersion: 0,
    authorId: identities.alex!.id,
  });
  expect(a.statusCode, a.body).toBe(200);
  expect(b.statusCode, b.body).toBe(200);
  expect(a.json().authorId).toBe(identities.alex!.id);
  expect(b.json().authorId).toBe(identities.bea!.id);
  expect((await get('bea', endpoint(w))).json().contributions).toHaveLength(2);
  const n = await withActor(
    runtime,
    identities.bea!.id,
    async (c) =>
      (
        await c.query(
          "UPDATE kompass.weekly_contributions SET body='Ändra någon annans' WHERE id=$1 RETURNING id",
          [a.json().id],
        )
      ).rowCount,
  );
  expect(n).toBe(0);
  await groups.removeMember(identities.alex!.id, group, identities.bea!.id);
  expect((await get('bea', endpoint(w))).statusCode).toBe(404);
  expect(
    (
      await post('bea', endpoint(w) + '/contribution', {
        body: 'Sen ändring',
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(404);
  expect((await get('alex', endpoint(w))).json().contributions).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ body: 'Min andra tanke', authorName: 'bea' }),
    ]),
  );
});
it('includes both calendar years and only same-workspace scheduled facts across New Year', async () => {
  const { id: w } = await shared('Årsskifte');
  for (const year of [2026, 2027]) {
    const result = await post('alex', root(w) + '/plans/' + year, {
      timeZone: 'Europe/Stockholm',
      vision: '',
      theme: String(year),
      priorities: '',
      more: '',
      less: '',
      quarters: [1, 2, 3, 4].map((quarter) => ({
        quarter,
        theme: '',
        priorities: '',
      })),
    });
    expect(result.statusCode, result.body).toBe(200);
  }
  await withActor(runtime, identities.alex!.id, async (c) => {
    for (const [ws, title, start, end] of [
      [w, 'Första', '2027-01-01T10:00Z', '2027-01-01T11:00Z'],
      [w, 'Andra', '2027-01-01T10:30Z', '2027-01-01T11:30Z'],
      [
        identities.alex!.personalWorkspaceId,
        'Privat händelse',
        '2027-01-01T10:00Z',
        '2027-01-01T11:00Z',
      ],
    ])
      await c.query(
        "INSERT INTO kompass.calendar_events(workspace_id,title,description,location,category,kind,local_start,time_zone,duration_minutes,disambiguation,start_at,end_at) VALUES($1,$2,'','','activity','timed',$3::timestamptz AT TIME ZONE 'UTC','UTC',60,'reject',$3,$4)",
        [ws, title, start, end],
      );
    await c.query(
      "INSERT INTO kompass.tasks(workspace_id,title,description,priority,status,planned_date) VALUES($1,'Planerad uppgift','','normal','planned','2026-12-31')",
      [w],
    );
  });
  const response = await get('alex', endpoint(w));
  expect(response.statusCode, response.body).toBe(200);
  expect(
    response.json().directionPlans.map((p: { year: number }) => p.year),
  ).toEqual([2026, 2027]);
  expect(response.json().schedule.tasks).toHaveLength(1);
  expect(response.json().schedule.events).toHaveLength(2);
  expect(response.json().overlaps.total).toBe(1);
  expect(response.body).not.toContain('Privat händelse');
});

it('enforces raw-role workspace, typed-reference, bounded-position and immutable-identity constraints', async () => {
  const { id: w } = await shared('Databasgränser');
  const plan = await save(w);
  const foreignPlan = await save(identities.alex!.personalWorkspaceId);
  const role = await item(w, 'role', 'Vän');
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query(
        "INSERT INTO kompass.weekly_priorities(workspace_id,plan_id,id,position,title,why,area_id) VALUES($1,$2,$3,0,'Fel typ','',$4)",
        [w, plan.id, randomUUID(), role.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '23514' });
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query(
        "INSERT INTO kompass.weekly_priorities(workspace_id,plan_id,id,position,title,why) VALUES($1,$2,$3,0,'Fel plan','')",
        [w, foreignPlan.id, randomUUID()],
      ),
    ),
  ).rejects.toMatchObject({ code: '23503' });
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query(
        "INSERT INTO kompass.weekly_priorities(workspace_id,plan_id,id,position,title,why) VALUES($1,$2,$3,7,'Åttonde position','')",
        [w, plan.id, randomUUID()],
      ),
    ),
  ).rejects.toMatchObject({ code: '23514' });
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query('UPDATE kompass.weekly_plans SET week_start=$2 WHERE id=$1', [
        plan.id,
        '2027-01-04',
      ]),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query(
        "INSERT INTO kompass.weekly_contributions(workspace_id,plan_id,author_id,recorded_name,body) VALUES($1,$2,$3,'bea','Spoof')",
        [w, plan.id, identities.bea!.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  expect(
    await withActor(
      runtime,
      identities.outsider!.id,
      async (c) =>
        (
          await c.query(
            'SELECT * FROM kompass.weekly_plans WHERE workspace_id=$1',
            [w],
          )
        ).rowCount,
    ),
  ).toBe(0);
  await expect(
    withActor(runtime, identities.outsider!.id, (c) =>
      c.query(
        "INSERT INTO kompass.weekly_plans(workspace_id,week_start,reflection,focus,recovery) VALUES($1,'2027-01-04','','','')",
        [w],
      ),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  const tables = await runtime.query(
    "SELECT relname,relrowsecurity,relforcerowsecurity FROM pg_class WHERE relnamespace='kompass'::regnamespace AND relname IN ('weekly_plans','weekly_priorities','weekly_contributions')",
  );
  expect(tables.rows).toHaveLength(3);
  expect(
    tables.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity),
  ).toBe(true);
});
async function waitForLock() {
  for (let n = 0; n < 100; n++) {
    if (
      (
        await admin.query(
          "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=$1 AND wait_event_type='Lock') AS waiting",
          [name],
        )
      ).rows[0].waiting
    )
      return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('Expected request to wait on a real PostgreSQL lock');
}
it('rejects a stale plan save after a held concurrent writer commits', async () => {
  const { id: w } = await shared('Samtidig vecka');
  const plan = await save(w);
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const arrived = new Promise<void>((resolve) => {
    started = resolve;
  });
  const held = withActor(runtime, identities.alex!.id, async (c) => {
    await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
    await c.query(
      "UPDATE kompass.weekly_plans SET focus='Samtidigt val',version=version+1 WHERE id=$1",
      [plan.id],
    );
    started();
    await gate;
  });
  await arrived;
  const pending = post('alex', endpoint(w), {
    ...blank(),
    expectedVersion: 1,
    focus: 'Gammalt underlag',
  });
  try {
    await waitForLock();
  } finally {
    release();
    await held;
  }
  expect((await pending).statusCode).toBe(409);
  expect((await get('alex', endpoint(w))).json().plan).toMatchObject({
    version: 2,
    focus: 'Samtidigt val',
  });
});
it('rechecks group membership after waiting behind a concurrent removal', async () => {
  const { id: w, group } = await shared('Borttagen medlem', true);
  await save(w);
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const arrived = new Promise<void>((resolve) => {
    started = resolve;
  });
  const held = withActor(runtime, identities.alex!.id, async (c) => {
    await c.query('SELECT kompass.remove_group_member($1,$2)', [
      group,
      identities.bea!.id,
    ]);
    started();
    await gate;
  });
  await arrived;
  const pending = post('bea', endpoint(w), {
    ...blank(),
    expectedVersion: 1,
    focus: 'Ska inte sparas',
  });
  try {
    await waitForLock();
  } finally {
    release();
    await held;
  }
  expect((await pending).statusCode).toBe(404);
  expect((await get('alex', endpoint(w))).json().plan).toMatchObject({
    version: 1,
    focus: '',
  });
});
it('fails explicitly when weekly schedule exceeds the existing complete-projection bound', async () => {
  const { id: w } = await shared('Stor kalender');
  await withActor(runtime, identities.alex!.id, (c) =>
    c.query(
      "INSERT INTO kompass.calendar_events(workspace_id,title,description,location,category,kind,start_date,end_date) SELECT $1,'Händelse '||n,'','','activity','all_day','2027-01-01','2027-01-02' FROM generate_series(1,1001) AS n",
      [w],
    ),
  );
  const response = await get('alex', endpoint(w));
  expect(response.statusCode).toBe(400);
  expect(response.json().code).toBe('RANGE_TOO_LARGE');
});

const reviewWeek = '2026-12-14';
const reviewEndpoint = (w: string) => endpoint(w, reviewWeek);
const reviewNotes = {
  conclusion: 'Vi hittade en lugnare rytm',
  nextSteps: 'Behålla utrymme för vila',
};
async function reviewPreview(w: string, person = 'alex') {
  const response = await post(
    person,
    reviewEndpoint(w) + '/review-preview',
    reviewNotes,
  );
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}
async function seedReviewTask(w: string) {
  return withActor(
    runtime,
    identities.alex!.id,
    async (c) =>
      (
        await c.query(
          "INSERT INTO kompass.tasks(workspace_id,title,description,priority,status,planned_date) VALUES($1,'Uppgiften vid reflektion','','normal','planned',$2) RETURNING id",
          [w, reviewWeek],
        )
      ).rows[0].id as string,
  );
}
it('captures immutable weekly facts and deduplicates concurrent retries while allowing explicit later revisions', async () => {
  const { id: w } = await shared('Veckohistorik');
  const area = await item(w, 'area', 'Vänner');
  const p = { ...priority(), areaId: area.id };
  await save(
    w,
    { ...blank(), focus: 'Lugn vecka', priorities: [p] },
    'alex',
    reviewWeek,
  );
  const taskId = await seedReviewTask(w);
  const preview = await reviewPreview(w);
  expect(preview.snapshot.plan.priorities[0].areaTitle).toBe('Vänner');
  expect(preview.snapshot.schedule.tasks[0].title).toBe(
    'Uppgiften vid reflektion',
  );
  const body = {
    ...reviewNotes,
    expectedContext: preview.expectedContext,
    requestId: randomUUID(),
  };
  const [first, retry] = await Promise.all([
    post('alex', reviewEndpoint(w) + '/reviews', body),
    post('alex', reviewEndpoint(w) + '/reviews', body),
  ]);
  expect(first.statusCode, first.body).toBe(200);
  expect(retry.statusCode, retry.body).toBe(200);
  expect(retry.json().id).toBe(first.json().id);
  expect(first.json()).toMatchObject({
    revision: 1,
    schemaVersion: 1,
    authorId: identities.alex!.id,
  });
  await save(
    w,
    { ...blank(), expectedVersion: 1, focus: 'Ändrad vecka', priorities: [p] },
    'alex',
    reviewWeek,
  );
  await withActor(runtime, identities.alex!.id, async (c) => {
    await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
    await c.query(
      "UPDATE kompass.tasks SET title='Ändrad uppgift',version=version+1 WHERE id=$1",
      [taskId],
    );
    await c.query(
      "UPDATE kompass.compass_items SET title='Nytt namn',version=version+1 WHERE id=$1",
      [area.id],
    );
  });
  const replay = await post('alex', reviewEndpoint(w) + '/reviews', body);
  expect(replay.statusCode).toBe(200);
  expect(replay.json()).toEqual(first.json());
  expect(
    (
      await post('alex', reviewEndpoint(w) + '/reviews', {
        ...body,
        conclusion: 'Annat innehåll',
      })
    ).statusCode,
  ).toBe(409);
  const fresh = await reviewPreview(w);
  const second = await post('alex', reviewEndpoint(w) + '/reviews', {
    ...reviewNotes,
    expectedContext: fresh.expectedContext,
    requestId: randomUUID(),
  });
  expect(second.statusCode, second.body).toBe(200);
  expect(second.json().revision).toBe(2);
  const history = (await get('alex', reviewEndpoint(w) + '/reviews')).json()
    .reviews;
  expect(history).toHaveLength(2);
  expect(history[1]).toEqual(first.json());
  const timeline = await get('alex', '/api/workspaces/' + w + '/history/2026');
  expect(timeline.statusCode).toBe(200);
  expect(timeline.json()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: 'weekly',
        revision: 1,
        theme: 'Lugn vecka',
        ...reviewNotes,
      }),
    ]),
  );
  expect(history[1].snapshot.plan.focus).toBe('Lugn vecka');
  expect(history[1].snapshot.plan.priorities[0].areaTitle).toBe('Vänner');
  expect(history[1].snapshot.schedule.tasks[0].title).toBe(
    'Uppgiften vid reflektion',
  );
});
it('detects priority edits and task additions, updates, movements and removal without a plan-version change', async () => {
  const { id: w } = await shared('Ändrat veckounderlag');
  await save(w, { ...blank(), priorities: [priority()] }, 'alex', reviewWeek);
  let taskId = '';
  const changes = [
    async () => {
      await withActor(runtime, identities.alex!.id, (c) =>
        c.query(
          "UPDATE kompass.weekly_priorities SET title='Ändrad prioritering' WHERE workspace_id=$1",
          [w],
        ),
      );
    },
    async () => {
      taskId = await seedReviewTask(w);
    },
    async () => {
      await withActor(runtime, identities.alex!.id, (c) =>
        c.query(
          "UPDATE kompass.tasks SET title='Nytt namn',version=version+1 WHERE id=$1",
          [taskId],
        ),
      );
    },
    async () => {
      await withActor(runtime, identities.alex!.id, (c) =>
        c.query(
          "UPDATE kompass.tasks SET planned_date='2026-12-21',version=version+1 WHERE id=$1",
          [taskId],
        ),
      );
    },
    async () => {
      await withActor(runtime, identities.alex!.id, (c) =>
        c.query(
          'UPDATE kompass.tasks SET planned_date=$2,version=version+1 WHERE id=$1',
          [taskId, reviewWeek],
        ),
      );
    },
    async () => {
      await withActor(runtime, identities.alex!.id, (c) =>
        c.query(
          'UPDATE kompass.tasks SET archived=true,version=version+1 WHERE id=$1',
          [taskId],
        ),
      );
    },
  ];
  for (const change of changes) {
    const preview = await reviewPreview(w);
    await change();
    const response = await post('alex', reviewEndpoint(w) + '/reviews', {
      ...reviewNotes,
      expectedContext: preview.expectedContext,
      requestId: randomUUID(),
    });
    expect(response.statusCode, response.body).toBe(409);
    expect(response.json().code).toBe('PREVIEW_CHANGED');
  }
  expect((await get('alex', reviewEndpoint(w))).json().plan.version).toBe(1);
  expect(
    (await get('alex', reviewEndpoint(w) + '/reviews')).json().reviews,
  ).toEqual([]);
});
it('detects changed contributions, workspace zone and current author name', async () => {
  const { id: w } = await shared('Reflektionsunderlag', true);
  await save(w, blank(), 'alex', reviewWeek);
  const changes = [
    () =>
      post('bea', reviewEndpoint(w) + '/contribution', {
        body: 'En ny tanke',
        expectedVersion: 0,
      }),
    () =>
      withActor(runtime, identities.alex!.id, (c) =>
        c.query("UPDATE kompass.workspaces SET time_zone='UTC' WHERE id=$1", [
          w,
        ]),
      ),
    () => groups.onboard(identities.alex!.id, 'Alex nytt namn'),
  ];
  try {
    for (const change of changes) {
      const preview = await reviewPreview(w);
      await change();
      const response = await post('alex', reviewEndpoint(w) + '/reviews', {
        ...reviewNotes,
        expectedContext: preview.expectedContext,
        requestId: randomUUID(),
      });
      expect(response.statusCode, response.body).toBe(409);
    }
  } finally {
    await groups.onboard(identities.alex!.id, 'alex');
  }
});
it('compares review context after a held concurrent schedule change commits', async () => {
  const { id: w } = await shared('Samtidig veckoreflektion');
  await save(w, blank(), 'alex', reviewWeek);
  const taskId = await seedReviewTask(w),
    preview = await reviewPreview(w);
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const arrived = new Promise<void>((resolve) => {
    started = resolve;
  });
  const held = withActor(runtime, identities.alex!.id, async (c) => {
    await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
    await c.query(
      "UPDATE kompass.tasks SET status='completed',completed_at=clock_timestamp(),version=version+1 WHERE id=$1",
      [taskId],
    );
    started();
    await gate;
  });
  await arrived;
  const pending = post('alex', reviewEndpoint(w) + '/reviews', {
    ...reviewNotes,
    expectedContext: preview.expectedContext,
    requestId: randomUUID(),
  });
  try {
    await waitForLock();
  } finally {
    release();
    await held;
  }
  expect((await pending).statusCode).toBe(409);
  expect(
    (await get('alex', reviewEndpoint(w) + '/reviews')).json().reviews,
  ).toEqual([]);
});
it('keeps reviews and replay records immutable under the runtime role and checks membership before replay', async () => {
  const { id: w, group } = await shared('Skyddad veckohistorik', true);
  await save(w, blank(), 'alex', reviewWeek);
  const preview = await reviewPreview(w, 'bea');
  const body = {
    ...reviewNotes,
    expectedContext: preview.expectedContext,
    requestId: randomUUID(),
  };
  const response = await post('bea', reviewEndpoint(w) + '/reviews', body);
  expect(response.statusCode, response.body).toBe(200);
  for (const statement of [
    "UPDATE kompass.weekly_reviews SET snapshot='{}'::jsonb WHERE workspace_id=$1",
    'DELETE FROM kompass.weekly_reviews WHERE workspace_id=$1',
    "UPDATE kompass.weekly_review_requests SET payload='{}'::jsonb WHERE workspace_id=$1",
    'DELETE FROM kompass.weekly_review_requests WHERE workspace_id=$1',
  ])
    await expect(
      withActor(runtime, identities.alex!.id, (c) => c.query(statement, [w])),
    ).rejects.toMatchObject({ code: '42501' });
  await groups.removeMember(identities.alex!.id, group, identities.bea!.id);
  expect(
    (await post('bea', reviewEndpoint(w) + '/reviews', body)).statusCode,
  ).toBe(404);
  expect((await get('bea', reviewEndpoint(w) + '/reviews')).statusCode).toBe(
    404,
  );
  expect(
    (await get('outsider', reviewEndpoint(w) + '/reviews')).statusCode,
  ).toBe(404);
  expect(
    await withActor(
      runtime,
      identities.outsider!.id,
      async (c) =>
        (
          await c.query(
            'SELECT * FROM kompass.weekly_reviews WHERE workspace_id=$1',
            [w],
          )
        ).rowCount,
    ),
  ).toBe(0);
  expect(
    (await get('alex', reviewEndpoint(w) + '/reviews')).json().reviews,
  ).toHaveLength(1);
});
it('requires an existing week that has begun and returns empty history without creating a plan', async () => {
  const { id: w } = await shared('Framtida reflektion');
  expect(
    (await get('alex', reviewEndpoint(w) + '/reviews')).json().reviews,
  ).toEqual([]);
  expect(
    (await post('alex', reviewEndpoint(w) + '/review-preview', reviewNotes))
      .statusCode,
  ).toBe(404);
  await save(w, blank(), 'alex', '2200-12-22');
  expect(
    (
      await post(
        'alex',
        endpoint(w, '2200-12-22') + '/review-preview',
        reviewNotes,
      )
    ).statusCode,
  ).toBe(400);
  const currentWeek = (await get('alex', root(w) + '/weekly/context')).json()
    .currentWeek;
  await save(w, blank(), 'alex', currentWeek);
  expect(
    (
      await post(
        'alex',
        endpoint(w, currentWeek) + '/review-preview',
        reviewNotes,
      )
    ).statusCode,
  ).toBe(200);
});

it('detects event additions and movement out of the selected week', async () => {
  const { id: w } = await shared('Kalenderunderlag');
  await save(w, blank(), 'alex', reviewWeek);
  let preview = await reviewPreview(w);
  const event = await post('alex', root(w) + '/calendar/events', {
    title: 'Vila',
    description: '',
    location: '',
    category: 'recovery',
    participantIds: [],
    kind: 'all_day',
    startDate: reviewWeek,
    endDate: '2026-12-15',
  });
  expect(event.statusCode, event.body).toBe(200);
  expect(
    (
      await post('alex', reviewEndpoint(w) + '/reviews', {
        ...reviewNotes,
        expectedContext: preview.expectedContext,
        requestId: randomUUID(),
      })
    ).statusCode,
  ).toBe(409);
  preview = await reviewPreview(w);
  await withActor(runtime, identities.alex!.id, (c) =>
    c.query(
      "UPDATE kompass.calendar_events SET start_date='2026-12-21',end_date='2026-12-22',version=version+1 WHERE id=$1",
      [event.json().id],
    ),
  );
  expect(
    (
      await post('alex', reviewEndpoint(w) + '/reviews', {
        ...reviewNotes,
        expectedContext: preview.expectedContext,
        requestId: randomUUID(),
      })
    ).statusCode,
  ).toBe(409);
  expect((await get('alex', reviewEndpoint(w))).json().plan.version).toBe(1);
});
it('compares derived linked-goal progress when an off-week milestone changes without a goal version bump', async () => {
  const { id: w } = await shared('Målunderlag');
  const goal = await post('alex', root(w) + '/goals', {
    type: 'milestone',
    title: 'Gemensam riktning',
    description: '',
    motivation: '',
    progressNote: '',
    areaId: null,
    status: 'planned',
    baseline: null,
    current: null,
    target: null,
    unit: '',
  });
  expect(goal.statusCode, goal.body).toBe(200);
  const annual = await post('alex', root(w) + '/plans/2026', {
    timeZone: 'Europe/Stockholm',
    vision: '',
    theme: '',
    priorities: '',
    more: '',
    less: '',
    quarters: [1, 2, 3, 4].map((quarter) => ({
      quarter,
      theme: '',
      priorities: '',
    })),
  });
  expect(annual.statusCode, annual.body).toBe(200);
  await save(
    w,
    { ...blank(), priorities: [{ ...priority(), goalId: goal.json().id }] },
    'alex',
    reviewWeek,
  );
  const milestoneId = await withActor(
    runtime,
    identities.alex!.id,
    async (c) =>
      (
        await c.query(
          "INSERT INTO kompass.milestones(workspace_id,plan_id,plan_year,title,description,success_definition,target_date,goal_id,status) VALUES($1,$2,2026,'Tidigare steg','','','2026-01-15',$3,'planned') RETURNING id",
          [w, annual.json().id, goal.json().id],
        )
      ).rows[0].id,
  );
  const preview = await reviewPreview(w);
  expect(preview.snapshot.goals[0].progress.percent).toBe(0);
  await withActor(runtime, identities.alex!.id, (c) =>
    c.query(
      "UPDATE kompass.milestones SET status='completed',completed_at=clock_timestamp(),version=version+1 WHERE id=$1",
      [milestoneId],
    ),
  );
  expect(
    (
      await post('alex', reviewEndpoint(w) + '/reviews', {
        ...reviewNotes,
        expectedContext: preview.expectedContext,
        requestId: randomUUID(),
      })
    ).statusCode,
  ).toBe(409);
  const fresh = await reviewPreview(w);
  expect(fresh.snapshot.goals[0].progress.percent).toBe(100);
  expect(fresh.snapshot.goals[0].version).toBe(
    preview.snapshot.goals[0].version,
  );
});

it('starts one shared guide per Monday, without replacing the plan or accepting stale steps', async () => {
  const { id } = await shared('Veckostund', true);
  const plan = await save(id, {
    ...blank(),
    focus: 'Familjetid',
    priorities: [priority()],
  });
  const path = endpoint(id) + '/guide';
  const step = { step: 'checkin', expectedVersion: 0 };
  expect(
    (await post('alex', path, { ...step, expectedVersion: 2_147_483_648 }))
      .statusCode,
  ).toBe(400);
  const competing = await Promise.all([
    post('alex', path, step),
    post('bea', path, step),
  ]);
  expect(competing.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  expect((await get('bea', endpoint(id))).json()).toMatchObject({
    plan,
    guide: { step: 'checkin', version: 1 },
  });
  expect(
    (await post('bea', path, { step: 'calendar', expectedVersion: 1 })).json(),
  ).toEqual({ step: 'calendar', version: 2 });
  expect(
    (await post('alex', path, { step: 'priorities', expectedVersion: 1 }))
      .statusCode,
  ).toBe(409);
  expect((await get('alex', endpoint(id))).json()).toMatchObject({
    plan,
    guide: { step: 'calendar', version: 2 },
  });
  const other = endpoint(id, '2027-01-04');
  expect((await get('alex', other)).json()).toMatchObject({
    plan: null,
    guide: null,
  });
  expect(
    (
      await post('alex', other + '/guide', {
        step: 'calendar',
        expectedVersion: 0,
      })
    ).statusCode,
  ).toBe(400);
  expect((await post('alex', other + '/guide', step)).statusCode).toBe(200);
  expect(
    (
      await post('bea', other + '/contribution', {
        body: 'Tillsammans',
        expectedVersion: 0,
      })
    ).statusCode,
  ).toBe(200);
  expect((await get('alex', other)).json()).toMatchObject({
    plan: { version: 1 },
    guide: { step: 'checkin', version: 1 },
    contributions: [{ authorId: identities.bea!.id, body: 'Tillsammans' }],
  });
  expect(
    (await post('alex', path, { step: 'unknown', expectedVersion: 2 }))
      .statusCode,
  ).toBe(400);
  expect(
    (await post('alex', endpoint(id, '2027-01-05') + '/guide', step))
      .statusCode,
  ).toBe(400);
  expect(
    (
      await post('alex', path, {
        step: 'calendar',
        expectedVersion: 2,
        body: 'Unwanted',
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (await app.inject('/openapi.json')).json().paths[
      '/api/workspaces/{id}/weekly/{week}/guide'
    ].post,
  ).toBeDefined();
});
it('protects the group guide through revocation, RLS and composite plan ownership', async () => {
  const { id, group } = await shared('Skyddad veckostund', true);
  const path = endpoint(id) + '/guide';
  const start = { step: 'checkin', expectedVersion: 0 };
  expect((await post('alex', path, start)).statusCode).toBe(200);
  const planId = (await get('bea', endpoint(id))).json().plan.id;
  const privateId = identities.alex!.personalWorkspaceId;
  const privateWeek = endpoint(privateId, '2029-01-01');
  expect((await post('alex', privateWeek + '/guide', start)).statusCode).toBe(
    404,
  );
  expect((await get('alex', privateWeek)).json()).toMatchObject({
    plan: null,
    guide: null,
  });
  expect((await post('outsider', path, start)).statusCode).toBe(404);
  await groups.removeMember(identities.alex!.id, group, identities.bea!.id);
  expect((await get('bea', endpoint(id))).statusCode).toBe(404);
  expect(
    (await post('bea', path, { step: 'calendar', expectedVersion: 1 }))
      .statusCode,
  ).toBe(404);
  const sql =
    'INSERT INTO kompass.weekly_guides(workspace_id,plan_id) VALUES($1,$2)';
  const other = await shared('Annan grupp');
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query(sql, [other.id, planId]),
    ),
  ).rejects.toMatchObject({ code: '23503' });
  const privatePlan = await save(privateId, blank(), 'alex', '2029-01-01');
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query(sql, [privateId, privatePlan.id]),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  await withActor(runtime, identities.bea!.id, async (c) => {
    expect(
      (
        await c.query(
          'SELECT * FROM kompass.weekly_guides WHERE workspace_id=$1',
          [id],
        )
      ).rows,
    ).toEqual([]);
    expect(
      (
        await c.query(
          "UPDATE kompass.weekly_guides SET step='calendar' WHERE workspace_id=$1",
          [id],
        )
      ).rowCount,
    ).toBe(0);
  });
  expect(
    (
      await runtime.query(
        "SELECT relforcerowsecurity,relrowsecurity FROM pg_class WHERE oid='kompass.weekly_guides'::regclass",
      )
    ).rows[0],
  ).toEqual({ relforcerowsecurity: true, relrowsecurity: true });
});

it('preserves the plan on upgrade and creates no implicit guide', async () => {
  const path = reviewEndpoint(upgradedGroup);
  expect((await get('alex', path)).json()).toMatchObject({
    plan: upgradedPlan,
    guide: null,
    contributions: [oldContribution],
  });
  expect(
    (
      await post('alex', path + '/guide', {
        step: 'checkin',
        expectedVersion: 0,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await post('alex', path + '/guide', {
        step: 'calendar',
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(200);
  expect((await get('alex', path)).json()).toMatchObject({
    plan: upgradedPlan,
    contributions: [oldContribution],
  });
  expect((await get('alex', path + '/reviews')).json().reviews).toEqual([
    oldReview,
  ]);
});

it('resumes versioned group notes from another member without overwriting on stale steps', async () => {
  const { id, group } = await shared('Anteckningar', true);
  const path = endpoint(id) + '/guide';
  const notes = {
    needs: 'Lugn',
    together: 'Simma',
    anticipation: 'Bada',
    omit: 'Förrådet',
    help: 'Tvätt',
  };
  expect(
    (await post('alex', path, { step: 'checkin', expectedVersion: 0 }))
      .statusCode,
  ).toBe(200);
  const edit = { step: 'checkin', expectedVersion: 1, notes };
  const saved = await post('alex', path, edit);
  expect(saved.statusCode).toBe(200);
  expect(
    (await post('bea', path, { ...edit, notes: { needs: 'Ny' } })).statusCode,
  ).toBe(409);
  for (const [i, step] of [
    'calendar',
    'priorities',
    'responsibilities',
    'dinners',
    'groceries',
    'summary',
  ].entries()) {
    const result = await post('bea', path, { step, expectedVersion: i + 2 });
    expect(result.json()).toEqual({ step, version: i + 3, notes });
  }
  expect((await get('alex', endpoint(id))).json().guide).toEqual({
    step: 'summary',
    version: 8,
    notes,
  });
  expect((await get('alex', endpoint(id, '2027-01-04'))).body).not.toContain(
    'Förrådet',
  );
  await groups.removeMember(identities.alex!.id, group, identities.bea!.id);
  expect(
    (await post('bea', path, { ...edit, expectedVersion: 8 })).statusCode,
  ).toBe(404);
  expect((await get('bea', path + '/preview')).statusCode).toBe(404);
});

it('confirms only the previewed group plan, keeps history immutable and independent of private content and late shopping changes', async () => {
  const { id, group } = await shared('Avtalat', true);
  const path = endpoint(id) + '/guide',
    shop = root(id) + '/food/shopping/' + week,
    meals = root(id) + '/food/weeks/' + week;
  const ok = async (url: string, body: object, who = 'alex') => {
    const r = await post(who, url, body);
    expect(r.statusCode, r.body).toBe(200);
    return r.json();
  };
  await save(id, {
    ...blank(),
    focus: 'Familj',
    reflection: 'Ej del av planen',
    priorities: [priority()],
  });
  await ok(endpoint(id) + '/contribution', {
    expectedVersion: 0,
    body: 'Ej i sammanfattning',
  });
  await ok(path, { step: 'checkin', expectedVersion: 0 });
  expect((await get('alex', path + '/preview')).statusCode).toBe(409);
  await ok(path, {
    step: 'summary',
    expectedVersion: 1,
    notes: { needs: 'Tyst morgon' },
  });
  const dinner = (
    await ok(meals, {
      action: 'text',
      date: week,
      expected: null,
      title: 'Soppa',
      servings: 2,
    })
  ).meals[0];
  const add = await ok(shop, {
    action: 'add',
    requestId: randomUUID(),
    item: { name: 'Smör', category: 'Kyl', quantity: null, unit: null },
  });
  const trip = await ok(shop, {
    action: 'assign',
    requestId: randomUUID(),
    expectedVersion: null,
    assigneeId: identities.bea!.id,
    plannedDate: '2026-12-27',
  });
  const event = await ok(root(id) + '/calendar/events', {
    kind: 'all_day',
    title: 'Utflykt',
    description: 'Dold beskrivning',
    location: '',
    category: 'activity',
    startDate: week,
    endDate: '2026-12-29',
    participantIds: [],
  });
  const preview = async () => {
    const r = await get('bea', path + '/preview');
    expect(r.statusCode).toBe(200);
    return r.json();
  };
  const confirm = (v: { token: string; version: number }) => ({
    token: v.token,
    expectedVersion: v.version,
  });
  const before = await preview();
  expect(before.snapshot).toMatchObject({
    notes: { needs: 'Tyst morgon' },
    focus: 'Familj',
    priorities: ['Vara närvarande'],
    events: [{ title: event.title }],
    dinners: [
      { title: 'Soppa', servings: 2 },
      null,
      null,
      null,
      null,
      null,
      null,
    ],
    groceries: [{ name: 'Smör', status: 'open' }],
    trip: { plannedDate: '2026-12-27', assigneeName: trip.task.assigneeName },
  });
  expect(JSON.stringify(before)).not.toMatch(
    /Ej del|Ej i samman|Dold beskrivning/,
  );
  await ok(meals, {
    action: 'servings',
    date: week,
    expected: dinner.revision,
    servings: 4,
  });
  const stale = async (v: typeof before) =>
    expect((await post('bea', path + '/confirm', confirm(v))).statusCode).toBe(
      409,
    );
  await stale(before);
  const next = await preview();
  await ok(shop, {
    action: 'mark',
    requestId: randomUUID(),
    id: add.items[0].id,
    expected: add.items[0].revision,
    status: 'home',
  });
  await stale(next);
  const revised = await preview();
  await ok(shop, {
    action: 'assign',
    requestId: randomUUID(),
    expectedVersion: trip.task.version,
    assigneeId: identities.alex!.id,
    plannedDate: week,
  });
  await stale(revised);
  const final = await preview(),
    body = confirm(final);
  expect((await post('outsider', path + '/confirm', body)).statusCode).toBe(
    404,
  );
  expect(
    (await post('bea', path + '/confirm', { ...body, snapshot: {} }))
      .statusCode,
  ).toBe(400);
  const saved = await ok(path + '/confirm', body, 'bea');
  expect(saved.snapshot).toEqual(final.snapshot);
  expect(saved.snapshot.tasks).toHaveLength(0);
  expect(saved.snapshot.trip.plannedDate).toBe(week);
  expect(saved.snapshot.dinners[0].servings).toBe(4);
  expect(saved.snapshot.groceries[0].status).toBe('home');
  await ok(path, {
    step: 'checkin',
    notes: { needs: 'Nytt' },
    expectedVersion: 2,
  });
  await ok(meals, {
    action: 'remove',
    expected: (await get('alex', meals)).json().meals[0].revision,
    date: week,
  });
  await ok(shop, {
    action: 'assign',
    requestId: randomUUID(),
    expectedVersion: 2,
    assigneeId: identities.bea!.id,
    plannedDate: '2026-12-30',
  });
  expect(await ok(path + '/confirm', body, 'bea')).toEqual(saved);
  for (const year of [2026, 2027]) {
    const record = await get(
      'bea',
      '/api/workspaces/' + id + '/history/' + year,
    );
    expect(record.statusCode).toBe(200);
    expect(record.json()).toMatchObject([
      {
        kind: 'agreement',
        start: week,
        end: '2027-01-03',
        revision: null,
        theme: 'Familj',
        needs: 'Tyst morgon',
      },
    ]);
    expect(record.body).not.toMatch(/Ej del|Ej i sammanfattning|Nytt|token/);
  }
  const history = path + '/history';
  expect((await get('alex', history)).json()).toEqual([saved]);
  expect((await get('alex', endpoint(id))).json().schedule.tasks).toHaveLength(
    1,
  );
  expect(
    (await get('alex', endpoint(id, '2027-01-04') + '/guide/history')).json(),
  ).toEqual([]);
  expect(
    (
      await get(
        'alex',
        endpoint(identities.alex!.personalWorkspaceId) + '/guide/history',
      )
    ).statusCode,
  ).toBe(404);
  await groups.removeMember(identities.alex!.id, group, identities.bea!.id);
  expect((await post('bea', path + '/confirm', body)).statusCode).toBe(404);
  for (const person of ['bea', 'outsider']) {
    expect((await get(person, history)).statusCode).toBe(404);
    await withActor(runtime, identities[person]!.id, async (c) =>
      expect(
        (
          await c.query(
            'SELECT * FROM kompass.weekly_agreements WHERE workspace_id=$1',
            [id],
          )
        ).rows,
      ).toEqual([]),
    );
  }
  await expect(
    withActor(runtime, identities.alex!.id, (c) =>
      c.query('DELETE FROM kompass.weekly_agreements WHERE workspace_id=$1', [
        id,
      ]),
    ),
  ).rejects.toMatchObject({ code: '42501' });
});
it('upgrades every old position without creating notes or rewriting versions', async () => {
  for (const old of previousGuides) {
    const path = endpoint(upgradedGroup, old.week);
    expect((await get('alex', path)).json().guide).toEqual({
      step: old.step,
      version: old.version,
    });
    expect(
      (
        await post('alex', path + '/guide', {
          step: 'dinners',
          expectedVersion: old.version,
        })
      ).json(),
    ).toEqual({ step: 'dinners', version: old.version + 1 });
  }
});

it('revisiting unchanged shopping and summary steps confirms the same agreement once', async () => {
  const { id } = await shared('Samma plan', true);
  const path = endpoint(id) + '/guide';
  const move = async (step: string, expectedVersion: number) => {
    const response = await post('alex', path, { step, expectedVersion });
    expect(response.statusCode).toBe(200);
  };
  const confirm = async () => {
    const preview = (await get('bea', path + '/preview')).json();
    const body = { expectedVersion: preview.version, token: preview.token };
    const results = await Promise.all(
      ['alex', 'bea'].map((person) => post(person, path + '/confirm', body)),
    );
    expect(results.map((r) => r.statusCode)).toEqual([200, 200]);
    expect(results[0]!.json()).toEqual(results[1]!.json());
    return results[0]!.json();
  };
  await move('checkin', 0);
  await move('summary', 1);
  const first = await confirm();
  await move('groceries', 2);
  await move('summary', 3);
  expect(await confirm()).toEqual(first);
  expect((await get('alex', path + '/history')).json()).toEqual([first]);
});
