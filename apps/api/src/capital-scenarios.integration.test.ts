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
const name = 'kompass_capital_' + randomUUID().replaceAll('-', '');
const origin = 'http://localhost:5173';
let runtime: pg.Pool,
  owner: pg.Pool,
  app: ReturnType<typeof buildApp>,
  groups: ReturnType<typeof createGroupStore>;
let nextAddress = 1,
  remoteAddress = '127.0.0.1';
const people: Record<
  string,
  { id: string; personalWorkspaceId: string; cookie: string }
> = {};
let beforeUpgrade: unknown;
let worker: pg.Pool;
const root = (w: string) => '/api/workspaces/' + w;
const endpoint = (w: string) => root(w) + '/finance';
const input = (title = 'Manuell tillgång') => ({
  id: randomUUID(),
  kind: 'asset',
  title,
  note: '',
  currency: 'SEK',
  amount: '10.00',
});
beforeEach(() => {
  remoteAddress = '127.0.0.' + ++nextAddress;
});
async function post(who: string, url: string, payload: object) {
  const cookie = people[who]!.cookie;
  const session = await app.inject({
    url: '/api/session',
    headers: { cookie },
    remoteAddress,
  });
  return app.inject({
    method: 'POST',
    url,
    headers: { cookie, origin, 'x-csrf-token': session.json().csrfToken },
    payload,
    remoteAddress,
  });
}
const get = (who: string, url: string) =>
  app.inject({ url, headers: { cookie: people[who]!.cookie }, remoteAddress });
async function command(who: string, url: string, payload: object) {
  const result = await post(who, url, payload);
  expect(result.statusCode, result.body).toBe(200);
  return result.json();
}
async function shared(label: string, member = false) {
  const group = await groups.create(people.alex!.id, label);
  const w = (await groups.detail(people.alex!.id, group))!.workspaceId;
  if (member) await joinGroup(group);
  return { group, w };
}
async function joinGroup(group: string) {
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await groups.createInvitation(
    people.alex!.id,
    group,
    'bea@example.test',
    token,
  );
  await groups.acceptInvitation(people.bea!.id, token);
}
async function snapshotLegacy() {
  return withActor(runtime, people.alex!.id, async (c) => {
    const result: Record<string, unknown> = {};
    for (const table of [
      'savings_plans',
      'planned_expenses',
      'finance_accounts',
      'finance_snapshots',
      'finance_snapshot_requests',
      'reminder_preferences',
      'reminders',
      'reminder_deliveries',
      'weekly_plans',
      'weekly_reviews',
      'weekly_review_requests',
      'tasks',
      'recurrence_series',
      'recurrence_occurrences',
      'recurrence_requests',
    ])
      result[table] = (
        await c.query(
          `SELECT row_to_json(t) AS row FROM kompass.${table} t WHERE workspace_id=$1 ORDER BY row_to_json(t)::text`,
          [people.alex!.personalWorkspaceId],
        )
      ).rows;
    return result;
  });
}
beforeAll(async () => {
  if (
    !(
      await admin.query("SELECT 1 FROM pg_roles WHERE rolname='kompass_worker'")
    ).rowCount
  ) {
    const definition = (
      await readFile('packages/database/local-init.sql', 'utf8')
    )
      .split('\n')
      .find((line) => line.startsWith('CREATE ROLE kompass_worker'))!;
    await admin.query(definition);
  }
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  const migrationUrl = url.toString();
  owner = new pg.Pool({ connectionString: migrationUrl });
  const folder = await mkdtemp(join(tmpdir(), 'kompass-pre-finance-planning-'));
  try {
    await cp('packages/database/migrations', folder, { recursive: true });
    const path = join(folder, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 17,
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
  for (const who of ['alex', 'bea', 'outsider']) {
    const initial = await app.inject('/api/session');
    const cookie = String(initial.headers['set-cookie']).split(';')[0]!;
    const login = await app.inject({
      method: 'POST',
      url: '/api/development/accounts',
      headers: { cookie, origin, 'x-csrf-token': initial.json().csrfToken },
      payload: { email: who + '@example.test', displayName: who },
    });
    expect(login.statusCode).toBe(200);
    const signed = String(login.headers['set-cookie']).split(';')[0]!;
    const session = (
      await app.inject({ url: '/api/session', headers: { cookie: signed } })
    ).json();
    people[who] = { ...session.user, cookie: signed };
  }
  const w = people.alex!.personalWorkspaceId;
  const week = root(w) + '/weekly/2026-12-14';
  await command('alex', week, {
    expectedVersion: 0,
    reflection: '',
    focus: 'Befintlig vecka',
    recovery: '',
    priorities: [],
  });
  const notes = { conclusion: 'Bevarad reflektion', nextSteps: '' };
  const preview = await command('alex', week + '/review-preview', notes);
  await command('alex', week + '/reviews', {
    ...notes,
    requestId: randomUUID(),
    expectedContext: preview.expectedContext,
  });
  await withActor(runtime, people.alex!.id, async (c) => {
    const task = (
      await c.query(
        "INSERT INTO kompass.tasks(workspace_id,title,description,priority,status,planned_date) VALUES($1,'Befintlig uppgift','','normal','planned','2090-01-03') RETURNING id",
        [w],
      )
    ).rows[0].id;
    const series = (
      await c.query(
        "INSERT INTO kompass.recurrence_series(workspace_id,kind,template,frequency,cadence_interval,start_date,until_date) VALUES($1,'task',$2,'daily',1,'2090-01-03','2090-01-03') RETURNING id",
        [
          w,
          JSON.stringify({
            title: 'Befintlig serie',
            plannedDate: '2090-01-03',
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
  await command('alex', root(w) + '/planning-settings', { timeZone: 'UTC' });
  await command('alex', root(w) + '/reminders/preferences', {
    enabled: true,
    expectedVersion: 0,
  });
  for (const state of ['pending', 'failed', 'cancelled', 'delivered']) {
    const reminder = await command('alex', root(w) + '/reminders', {
      id: randomUUID(),
      title: 'Bevarad ' + state,
      localStart: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
      timeZone: 'UTC',
      disambiguation: 'reject',
      weekStart: null,
    });
    if (state !== 'pending')
      await owner.query(
        'UPDATE kompass.reminders SET state=$2,next_attempt_at=NULL,attempts=$3 WHERE id=$1',
        [reminder.id, state, state === 'failed' ? 5 : 0],
      );
    if (state === 'delivered')
      await owner.query(
        `INSERT INTO kompass.reminder_deliveries(workspace_id,user_id,reminder_id,title,due_at,local_start,time_zone,source_offset,week_start) SELECT workspace_id,user_id,id,title,due_at,local_start,time_zone,source_offset,week_start FROM kompass.reminders WHERE id=$1`,
        [reminder.id],
      );
  }
  await command('alex', endpoint(w) + '/accounts', input('Bevarat saldo'));
  const balancePreview = await command(
    'alex',
    endpoint(w) + '/snapshot-preview',
    { asOf: '2026-01-01', note: 'Bevarad lägesbild' },
  );
  await command('alex', endpoint(w) + '/snapshots', {
    asOf: '2026-01-01',
    note: 'Bevarad lägesbild',
    requestId: randomUUID(),
    expectedContext: balancePreview.expectedContext,
  });
  for (const kind of ['savings', 'expenses'])
    await command('alex', endpoint(w) + '/planning/' + kind, {
      id: randomUUID(),
      title: 'Bevarad plan',
      note: '',
      currency: 'SEK',
      amount: '12.34',
      ...(kind === 'savings'
        ? { startMonth: '2026-12', endMonth: null }
        : { date: '2027-01-15' }),
    });
  beforeUpgrade = await snapshotLegacy();
  await migrateDatabase(migrationUrl);
  url.username = 'kompass_worker';
  url.password = 'local_worker_only';
  worker = new pg.Pool({ connectionString: url.toString(), max: 3 });
});
afterAll(async () => {
  await worker?.end();
  await app?.close();
  await runtime?.end();
  await owner?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});

const path = (w: string) => endpoint(w) + '/scenarios';
const make = (title = 'Jämförelse') => ({
  id: randomUUID(),
  title,
  note: '',
  modelVersion: 1,
  assumptions: {
    start: '100.00',
    monthly: '10.00',
    currency: 'SEK',
    years: 10,
    rateA: 200,
    rateB: 500,
    inflation: 200,
  },
});
const change = (row: Record<string, unknown>, changes: object = {}) => ({
  id: row.id,
  title: row.title,
  note: row.note,
  modelVersion: row.modelVersion,
  assumptions: row.assumptions,
  archived: row.archived,
  expectedVersion: row.version,
  ...changes,
});
const edit = (w: string, id: string) => path(w) + '/' + id + '/edit';
it('upgrades17→18 preserving all existing finance and planning rows', async () => {
  expect(await snapshotLegacy()).toEqual(beforeUpgrade);
  expect(
    (await owner.query('SELECT * FROM kompass.capital_scenarios')).rowCount,
  ).toBe(0);
});
it('creates, reads, changes currency, archives and restores a comparison without changing balances', async () => {
  const { w } = await shared('CRUD');
  const value = make();
  const first = await command('alex', path(w), value);
  expect(first).toMatchObject({
    ...value,
    version: 1,
    archived: false,
    workspaceId: w,
  });
  expect((await get('alex', path(w))).json().items).toEqual([first]);
  expect((await get('alex', path(w) + '/' + first.id)).json()).toEqual(first);
  const updated = await command(
    'alex',
    edit(w, first.id),
    change(first, { assumptions: { ...value.assumptions, currency: 'EUR' } }),
  );
  const archived = await command(
    'alex',
    edit(w, first.id),
    change(updated, { archived: true }),
  );
  expect((await get('alex', path(w))).json().items).toEqual([]);
  expect((await get('alex', path(w) + '/archived')).json().items).toEqual([
    archived,
  ]);
  const restored = await command(
    'alex',
    edit(w, first.id),
    change(archived, { archived: false }),
  );
  expect(restored.version).toBe(4);
  expect(
    (await get('alex', endpoint(w) + '/accounts')).json().accounts,
  ).toEqual([]);
  expect(await snapshotLegacy()).toEqual(beforeUpgrade);
});
it('replays normalized original creation as current record after a member edits and archives it', async () => {
  const { w } = await shared('Replay', true),
    value = make();
  const first = await command('alex', path(w), {
    ...value,
    title: ' ' + value.title + ' ',
    assumptions: { ...value.assumptions, start: '100' },
  });
  const changed = await command(
    'bea',
    edit(w, first.id),
    change(first, { title: 'Ändrad', archived: true }),
  );
  expect(await command('alex', path(w), value)).toEqual(changed);
  expect(
    (await post('alex', path(w), { ...value, title: 'Annat' })).statusCode,
  ).toBe(409);
  expect(
    (await post('alex', edit(w, first.id), change(first))).statusCode,
  ).toBe(409);
});
it('serializes competing member edits with one winner', async () => {
  const { w } = await shared('Concurrent edits', true);
  const first = await command('alex', path(w), make());
  const results = await Promise.all(
    ['alex', 'bea'].map((who) =>
      post(who, edit(w, first.id), change(first, { title: who })),
    ),
  );
  expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  expect((await get('alex', path(w) + '/' + first.id)).json().version).toBe(2);
});
it('protects personal/group reads, writes, cursor and replay after removal', async () => {
  const personal = people.alex!.personalWorkspaceId,
    value = make();
  const row = await command('alex', path(personal), value);
  for (const suffix of ['', '/archived', '/' + row.id])
    expect((await get('bea', path(personal) + suffix)).statusCode).toBe(404);
  expect((await post('bea', path(personal), value)).statusCode).toBe(404);
  const { w, group } = await shared('Removal', true);
  const first = await command('bea', path(w), make());
  expect((await get('alex', path(w) + '/' + row.id)).statusCode).toBe(404);
  expect(
    (await get('alex', path(w) + '/archived?before=' + row.id)).statusCode,
  ).toBe(404);
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await get('bea', path(w))).statusCode).toBe(404);
  expect((await post('bea', edit(w, first.id), change(first))).statusCode).toBe(
    404,
  );
  expect(
    (await post('bea', path(w), { ...make(), id: first.id })).statusCode,
  ).toBe(404);
});
it('rejects invalid assumptions, mismatched ids, missing identity and CSRF', async () => {
  const { w } = await shared('Validation'),
    value = make();
  for (const changes of [
    { modelVersion: 2 },
    { assumptions: { ...value.assumptions, rateA: 0.5 } },
    { assumptions: { ...value.assumptions, years: 51 } },
    { title: ' ' },
  ])
    expect(
      (await post('alex', path(w), { ...value, ...changes })).statusCode,
    ).toBe(400);
  const row = await command('alex', path(w), value);
  expect(
    (await post('alex', edit(w, row.id), change(row, { id: randomUUID() })))
      .statusCode,
  ).toBe(400);
  expect((await app.inject({ url: path(w) })).statusCode).toBe(401);
  expect(
    (
      await app.inject({
        method: 'POST',
        url: path(w),
        headers: { cookie: people.alex!.cookie, origin },
        payload: make(),
      })
    ).statusCode,
  ).toBe(403);
});
async function seed(w: string, count: number, archived = false) {
  await owner.query(
    `INSERT INTO kompass.capital_scenarios(id,workspace_id,title,note,currency,start_amount,monthly_amount,years,rate_a,rate_b,inflation,initial_payload,archived)
 SELECT gen_random_uuid(),$1,'Fixture '||i,'','SEK',100,10,10,200,500,200,'{}'::jsonb,$3 FROM generate_series(1,$2) i`,
    [w, count, archived],
  );
}
it('serializes the final active slot, rejects restore at capacity, permits edit and replay', async () => {
  const { w } = await shared('Capacity', true);
  await seed(w, 99);
  const a = make('A'),
    b = make('B');
  const results = await Promise.all([
    post('alex', path(w), a),
    post('bea', path(w), b),
  ]);
  expect(results.map((r) => r.statusCode).sort()).toEqual([200, 400]);
  const winner = results.find((r) => r.statusCode === 200)!.json();
  expect(await command('alex', path(w), winner.title === 'A' ? a : b)).toEqual(
    winner,
  );
  const changed = await command(
    'alex',
    edit(w, winner.id),
    change(winner, { title: 'Redigerad' }),
  );
  await seed(w, 1, true);
  const archived = (await get('alex', path(w) + '/archived')).json().items[0];
  expect(
    (
      await post(
        'alex',
        edit(w, archived.id),
        change(archived, { archived: false }),
      )
    ).json().code,
  ).toBe('RANGE_TOO_LARGE');
  await command(
    'alex',
    edit(w, changed.id),
    change(changed, { archived: true }),
  );
  expect(
    (
      await command(
        'alex',
        edit(w, archived.id),
        change(archived, { archived: false }),
      )
    ).archived,
  ).toBe(false);
});
it('pages tied archive dates without duplicates even after restoring the cursor', async () => {
  const { w } = await shared('Archive');
  await seed(w, 55, true);
  await owner.query(
    "UPDATE kompass.capital_scenarios SET created_at='2026-01-01' WHERE workspace_id=$1",
    [w],
  );
  const first = (await get('alex', path(w) + '/archived')).json();
  expect(first.items).toHaveLength(50);
  const cursor = first.items.find(
    (r: { id: string }) => r.id === first.nextCursor,
  );
  await command(
    'alex',
    edit(w, cursor.id),
    change(cursor, { archived: false }),
  );
  const second = (
    await get('alex', path(w) + '/archived?before=' + first.nextCursor)
  ).json();
  expect(second.items).toHaveLength(5);
  expect(second.nextCursor).toBeNull();
  expect(new Set([...first.items, ...second.items].map((r) => r.id)).size).toBe(
    55,
  );
});
it('enforces forced RLS, narrow grants, immutable identity and scalar checks through runtime SQL', async () => {
  const w = people.alex!.personalWorkspaceId;
  const row = (await get('alex', path(w))).json().items[0];
  expect(
    (
      await owner.query(
        "SELECT relforcerowsecurity FROM pg_class WHERE oid='kompass.capital_scenarios'::regclass",
      )
    ).rows[0].relforcerowsecurity,
  ).toBe(true);
  expect(
    await withActor(
      runtime,
      people.bea!.id,
      async (c) =>
        (
          await c.query(
            'SELECT * FROM kompass.capital_scenarios WHERE workspace_id=$1',
            [w],
          )
        ).rowCount,
    ),
  ).toBe(0);
  for (const field of [
    'workspace_id',
    'id',
    'initial_payload',
    'created_at',
    'model_version',
  ])
    await expect(
      withActor(runtime, people.alex!.id, (c) =>
        c.query(
          `UPDATE kompass.capital_scenarios SET ${field}=${field} WHERE id=$1`,
          [row.id],
        ),
      ),
    ).rejects.toMatchObject({ code: '42501' });
  await expect(
    withActor(runtime, people.alex!.id, (c) =>
      c.query('DELETE FROM kompass.capital_scenarios WHERE id=$1', [row.id]),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  for (const clause of [
    'start_amount=0.001',
    'monthly_amount=-1',
    'years=51',
    'rate_a=-5001',
    'rate_b=5001',
    'inflation=-1',
  ])
    await expect(
      withActor(runtime, people.alex!.id, (c) =>
        c.query(
          `UPDATE kompass.capital_scenarios SET ${clause},version=version+1 WHERE id=$1`,
          [row.id],
        ),
      ),
    ).rejects.toMatchObject({ code: '23514' });
  await expect(
    withActor(runtime, people.alex!.id, (c) =>
      c.query(
        "UPDATE kompass.capital_scenarios SET title='No version' WHERE id=$1",
        [row.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '23514' });
  await expect(
    worker.query('SELECT * FROM kompass.capital_scenarios'),
  ).rejects.toMatchObject({ code: '42501' });
});
