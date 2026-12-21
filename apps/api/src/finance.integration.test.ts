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
const name = 'kompass_finance_' + randomUUID().replaceAll('-', '');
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
  const folder = await mkdtemp(join(tmpdir(), 'kompass-pre-finance-'));
  try {
    await cp('packages/database/migrations', folder, { recursive: true });
    const path = join(folder, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 15,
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

const accounts = (w: string) => endpoint(w) + '/accounts';
const edit = (w: string, id: string) => accounts(w) + '/' + id + '/edit';
it('upgrades15→16 while preserving reminders, inbox, weekly history and recurrence', async () => {
  expect(await snapshotLegacy()).toEqual(beforeUpgrade);
  expect(
    Number(
      (await owner.query('SELECT count(*) FROM drizzle.__drizzle_migrations'))
        .rows[0].count,
    ),
  ).toBe(17);
  expect(
    (await owner.query('SELECT * FROM kompass.finance_accounts')).rowCount,
  ).toBe(0);
});
it('reads empty balances and server dates without creating records', async () => {
  const w = people.outsider!.personalWorkspaceId;
  expect((await get('outsider', accounts(w))).json()).toEqual({
    accounts: [],
    totals: [],
    financialGoals: [],
  });
  expect(
    (await get('outsider', endpoint(w) + '/context')).json(),
  ).toMatchObject({
    asOf: expect.stringMatching(/^20\d\d-\d\d-\d\d$/),
    timeZone: expect.any(String),
  });
  expect(
    (
      await owner.query(
        'SELECT * FROM kompass.finance_accounts WHERE workspace_id=$1',
        [w],
      )
    ).rowCount,
  ).toBe(0);
});
it('creates exact currency totals and never includes financial goal amounts in the balance', async () => {
  const { w } = await shared('Exakta belopp');
  await command('alex', accounts(w), { ...input('A'), amount: '0.10' });
  await command('alex', accounts(w), { ...input('B'), amount: '0.20' });
  await command('alex', accounts(w), {
    ...input('Skuld'),
    kind: 'liability',
    amount: '0.15',
  });
  await command('alex', accounts(w), {
    ...input('Dollar'),
    currency: 'USD',
    amount: '3',
  });
  const goal = await command('alex', root(w) + '/goals', {
    type: 'financial',
    title: 'Separat mål',
    description: '',
    motivation: '',
    progressNote: '',
    areaId: null,
    status: 'planned',
    baseline: '0',
    current: '75',
    target: '100',
    unit: '',
    currency: 'GBP',
  });
  const result = (await get('alex', accounts(w))).json();
  expect(result.financialGoals).toHaveLength(1);
  expect(result.financialGoals[0]).toMatchObject({
    id: goal.id,
    currency: 'GBP',
    current: '75.00',
  });
  expect(result.totals).toEqual([
    { currency: 'SEK', assets: '0.30', liabilities: '0.15', net: '0.15' },
    { currency: 'USD', assets: '3.00', liabilities: '0.00', net: '3.00' },
  ]);
  expect(
    result.accounts.find((r: { title: string }) => r.title === 'Dollar').amount,
  ).toBe('3.00');
});
it('edits, archives and restores with stable create identity and optimistic conflicts', async () => {
  const { w } = await shared('Historikidentitet'),
    original = input();
  const created = await command('alex', accounts(w), original);
  const edited = await command('alex', edit(w, created.id), {
    ...original,
    title: 'Ändrad',
    amount: '12.50',
    archived: false,
    expectedVersion: 1,
  });
  expect(edited.version).toBe(2);
  expect((await command('alex', accounts(w), original)).title).toBe('Ändrad');
  expect(
    (await post('alex', accounts(w), { ...original, amount: '11' })).statusCode,
  ).toBe(409);
  expect(
    (
      await post('alex', edit(w, created.id), {
        ...original,
        archived: false,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (
      await post('alex', edit(w, created.id), {
        ...original,
        currency: 'EUR',
        archived: false,
        expectedVersion: 2,
      })
    ).statusCode,
  ).toBe(400);
  const archived = await command('alex', edit(w, created.id), {
    ...original,
    amount: '12.50',
    archived: true,
    expectedVersion: 2,
  });
  expect((await get('alex', accounts(w))).json().accounts).toEqual([]);
  expect(
    (await get('alex', endpoint(w) + '/archived')).json().items[0].id,
  ).toBe(archived.id);
  await command('alex', edit(w, created.id), {
    ...original,
    archived: false,
    expectedVersion: 3,
  });
  expect((await get('alex', accounts(w))).json().accounts).toHaveLength(1);
});
it('allows shared collaboration but never another private workspace or revoked replays', async () => {
  const { group, w } = await shared('Gemensam ekonomi', true),
    value = input();
  const created = await command('alex', accounts(w), value);
  await command('bea', edit(w, created.id), {
    ...value,
    title: 'Gemensamt ändrad',
    archived: false,
    expectedVersion: 1,
  });
  expect((await get('alex', accounts(w))).json().accounts[0].title).toBe(
    'Gemensamt ändrad',
  );
  for (const who of ['bea', 'outsider'])
    expect(
      (await get(who, accounts(people.alex!.personalWorkspaceId))).statusCode,
    ).toBe(404);
  expect((await get('outsider', accounts(w))).statusCode).toBe(404);
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await post('bea', accounts(w), value)).statusCode).toBe(404);
  expect((await get('bea', endpoint(w) + '/archived')).statusCode).toBe(404);
});
it('rejects precision, recipient/scope injection and invalid currencies at the API boundary', async () => {
  const { w } = await shared('Validering');
  for (const patch of [
    { amount: '0.001' },
    { amount: '-1' },
    { amount: '1e3' },
    { amount: '10000000000000.00' },
    { currency: 'GBP' },
    { workspaceId: people.bea!.personalWorkspaceId },
    { userId: people.bea!.id },
  ])
    expect(
      (await post('alex', accounts(w), { ...input(), ...patch })).statusCode,
    ).toBe(400);
});
it('enforces the100 active cap on creation and restore, including direct runtime writes', async () => {
  const { w } = await shared('Kapacitet'),
    value = input();
  const first = await command('alex', accounts(w), value);
  await owner.query(
    `INSERT INTO kompass.finance_accounts(id,workspace_id,kind,title,note,currency,amount,initial_payload) SELECT gen_random_uuid(),$1,'asset','Post '||n,'','SEK',0,'{}'::jsonb FROM generate_series(1,99)n`,
    [w],
  );
  expect((await post('alex', accounts(w), input())).json().code).toBe(
    'RANGE_TOO_LARGE',
  );
  await command('alex', edit(w, first.id), {
    ...value,
    archived: true,
    expectedVersion: 1,
  });
  const extra = await command('alex', accounts(w), input('Ny plats'));
  expect(
    (
      await post('alex', edit(w, first.id), {
        ...value,
        archived: false,
        expectedVersion: 2,
      })
    ).json().code,
  ).toBe('RANGE_TOO_LARGE');
  await expect(
    withActor(runtime, people.alex!.id, (c) =>
      c.query(
        'UPDATE kompass.finance_accounts SET archived=false,version=version+1 WHERE id=$1',
        [first.id],
      ),
    ),
  ).rejects.toThrow();
  await command('alex', edit(w, extra.id), {
    ...input(),
    id: extra.id,
    title: extra.title,
    archived: true,
    expectedVersion: 1,
  });
  await command('alex', edit(w, first.id), {
    ...value,
    archived: false,
    expectedVersion: 2,
  });
  expect((await get('alex', accounts(w))).json().accounts).toHaveLength(100);
});
it('pages archived accounts with stable ties and an authorized cursor, even after the cursor is restored', async () => {
  const { w } = await shared('Arkiv');
  await owner.query(
    `INSERT INTO kompass.finance_accounts(id,workspace_id,kind,title,note,currency,amount,initial_payload,archived,created_at) SELECT gen_random_uuid(),$1,'asset','Arkiv '||n,'','SEK',0,'{}'::jsonb,true,'2026-01-01T00:00Z' FROM generate_series(1,51)n`,
    [w],
  );
  const first = (await get('alex', endpoint(w) + '/archived')).json();
  expect(first.items).toHaveLength(50);
  const cursor = first.items[49];
  await command('alex', edit(w, cursor.id), {
    id: cursor.id,
    kind: cursor.kind,
    title: cursor.title,
    note: cursor.note,
    currency: cursor.currency,
    amount: cursor.amount,
    archived: false,
    expectedVersion: cursor.version,
  });
  const second = (
    await get('alex', endpoint(w) + '/archived?before=' + first.nextCursor)
  ).json();
  expect(second.items).toHaveLength(1);
  expect(second.nextCursor).toBeNull();
  expect(new Set([...first.items, ...second.items].map((r) => r.id)).size).toBe(
    51,
  );
  expect(
    (
      await get(
        'alex',
        endpoint(people.alex!.personalWorkspaceId) +
          '/archived?before=' +
          first.nextCursor,
      )
    ).statusCode,
  ).toBe(404);
});
it('protects precision, scope, identity, version and deletion through raw runtime access', async () => {
  const { w } = await shared('Direktdatabas');
  const value = input();
  const created = await command('alex', accounts(w), value);
  for (const [sql, args] of [
    [
      'UPDATE kompass.finance_accounts SET amount=0.001,version=version+1 WHERE id=$1',
      [created.id],
    ],
    [
      "UPDATE kompass.finance_accounts SET currency='USD',version=version+1 WHERE id=$1",
      [created.id],
    ],
    ['UPDATE kompass.finance_accounts SET amount=11 WHERE id=$1', [created.id]],
    [
      'UPDATE kompass.finance_accounts SET workspace_id=$2 WHERE id=$1',
      [created.id, people.bea!.personalWorkspaceId],
    ],
    [
      "UPDATE kompass.finance_accounts SET initial_payload='{}' WHERE id=$1",
      [created.id],
    ],
    ['DELETE FROM kompass.finance_accounts WHERE id=$1', [created.id]],
    [
      "INSERT INTO kompass.finance_accounts(id,workspace_id,kind,title,note,currency,amount,initial_payload) VALUES($1,$2,'asset','Förbjuden','','SEK',1,'{}')",
      [randomUUID(), people.bea!.personalWorkspaceId],
    ],
  ] as const)
    await expect(
      withActor(runtime, people.alex!.id, (c) => c.query(sql, [...args])),
    ).rejects.toThrow();
  expect((await get('alex', accounts(w))).json().accounts[0]).toMatchObject({
    amount: '10.00',
    currency: 'SEK',
    version: 1,
  });
});

it('rechecks membership after a held removal lock before accepting creation', async () => {
  const { group, w } = await shared('Samtidig borttagning', true);
  const gate = await owner.connect();
  try {
    await gate.query('BEGIN');
    await gate.query('SELECT id FROM kompass.groups WHERE id=$1 FOR UPDATE', [
      group,
    ]);
    const request = post('bea', accounts(w), input());
    let blocked = false;
    for (let i = 0; i < 100; i++) {
      const state = await owner.query(
        "SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%lock_content_workspace%'",
      );
      if (state.rowCount) {
        blocked = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(blocked).toBe(true);
    await gate.query(
      'DELETE FROM kompass.group_members WHERE group_id=$1 AND user_id=$2',
      [group, people.bea!.id],
    );
    await gate.query('COMMIT');
    expect((await request).statusCode).toBe(404);
    expect(
      (
        await owner.query(
          'SELECT * FROM kompass.finance_accounts WHERE workspace_id=$1',
          [w],
        )
      ).rowCount,
    ).toBe(0);
  } finally {
    await gate.query('ROLLBACK');
    gate.release();
  }
});
