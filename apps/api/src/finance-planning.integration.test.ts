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
const name = 'kompass_finance_planning_' + randomUUID().replaceAll('-', '');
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
      (entry: { idx: number }) => entry.idx <= 16,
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

const planning = (w: string) => endpoint(w) + '/planning';
const make = (kind: 'savings' | 'expenses', title = 'Planering') => ({
  id: randomUUID(),
  title,
  note: '',
  currency: 'SEK',
  amount: '0.10',
  ...(kind === 'savings'
    ? { startMonth: '2026-12', endMonth: '2027-01' }
    : { date: '2027-01-15' }),
});
const change = (
  kind: 'savings' | 'expenses',
  row: Record<string, unknown>,
  changes: object = {},
) => ({
  id: row.id,
  title: row.title,
  note: row.note,
  currency: row.currency,
  amount: row.amount,
  archived: row.archived,
  expectedVersion: row.version,
  ...(kind === 'savings'
    ? { startMonth: row.startMonth, endMonth: row.endMonth, paused: row.paused }
    : { date: row.date, completed: row.completed }),
  ...changes,
});
it('upgrades16→17 preserving balances, snapshot payloads/requests, reminders and planning history', async () => {
  expect(await snapshotLegacy()).toEqual(beforeUpgrade);
  const journal = JSON.parse(
    await readFile('packages/database/migrations/meta/_journal.json', 'utf8'),
  );
  expect(
    Number(
      (await owner.query('SELECT count(*) FROM drizzle.__drizzle_migrations'))
        .rows[0].count,
    ),
  ).toBe(journal.entries.length);
  expect(
    (await owner.query('SELECT * FROM kompass.savings_plans')).rowCount,
  ).toBe(0);
  expect(
    (await owner.query('SELECT * FROM kompass.planned_expenses')).rowCount,
  ).toBe(0);
});
it('reads the server-local month without creating records and rejects invalid month queries', async () => {
  const w = people.outsider!.personalWorkspaceId;
  const response = await get('outsider', planning(w));
  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    savings: [],
    expenses: [],
    totals: [],
  });
  expect(response.json().context.month).toBe(
    response.json().context.today.slice(0, 7),
  );
  expect(
    (await get('outsider', planning(w) + '?month=2026-13')).statusCode,
  ).toBe(400);
  expect(
    (await get('outsider', planning(w) + '?month=2201-01')).statusCode,
  ).toBe(400);
});
for (const kind of ['savings', 'expenses'] as const) {
  const table = kind === 'savings' ? 'savings_plans' : 'planned_expenses';
  it(
    kind +
      ': creates, edits, excludes paused/completed, archives and restores without changing actual balances',
    async () => {
      const { w } = await shared(kind + ' CRUD');
      const path = planning(w) + '/' + kind;
      const first = await command('alex', path, make(kind));
      expect(first).toMatchObject({
        amount: '0.10',
        version: 1,
        archived: false,
      });
      const view = (await get('alex', planning(w) + '?month=2027-01')).json();
      expect(view[kind]).toHaveLength(1);
      expect(
        view.totals[0][
          kind === 'savings' ? 'monthlySavings' : 'plannedExpenses'
        ],
      ).toBe('0.10');
      const flag = kind === 'savings' ? 'paused' : 'completed';
      const stopped = await command(
        'alex',
        path + '/' + first.id + '/edit',
        change(kind, first, { [flag]: true }),
      );
      expect(
        (await get('alex', planning(w) + '?month=2027-01')).json().totals[0][
          kind === 'savings' ? 'monthlySavings' : 'plannedExpenses'
        ],
      ).toBe('0.00');
      const archived = await command(
        'alex',
        path + '/' + first.id + '/edit',
        change(kind, stopped, { archived: true }),
      );
      expect((await get('alex', planning(w))).json()[kind]).toHaveLength(0);
      expect((await get('alex', path + '/archived')).json().items).toHaveLength(
        1,
      );
      const restored = await command(
        'alex',
        path + '/' + first.id + '/edit',
        change(kind, archived, {
          archived: false,
          [flag]: false,
          amount: '0.20',
        }),
      );
      expect(restored).toMatchObject({
        version: 4,
        amount: '0.20',
        archived: false,
      });
      expect(
        (await get('alex', endpoint(w) + '/accounts')).json(),
      ).toMatchObject({ accounts: [], totals: [], financialGoals: [] });
      expect(
        (await get('alex', endpoint(w) + '/snapshots')).json().items,
      ).toHaveLength(0);
    },
  );
  it(
    kind +
      ': deduplicates normalized original creation after another member edits, rejects changed replay and stale versions',
    async () => {
      const { w } = await shared(kind + ' replay', true),
        path = planning(w) + '/' + kind,
        value = make(kind);
      const first = await command('alex', path, { ...value, amount: '0.1' });
      const edited = await command(
        'bea',
        path + '/' + first.id + '/edit',
        change(kind, first, { title: 'Ändrad av medlem', amount: '0.20' }),
      );
      expect(await command('alex', path, value)).toEqual(edited);
      expect(
        (await post('alex', path, { ...value, title: 'Annan begäran' }))
          .statusCode,
      ).toBe(409);
      expect(
        (
          await post(
            'alex',
            path + '/' + first.id + '/edit',
            change(kind, first),
          )
        ).statusCode,
      ).toBe(409);
      expect(
        (
          await post(
            'alex',
            path + '/' + first.id + '/edit',
            change(kind, edited, { currency: 'EUR' }),
          )
        ).statusCode,
      ).toBe(400);
      expect(
        (
          await post(
            'alex',
            path + '/' + first.id + '/edit',
            change(kind, edited, { id: randomUUID() }),
          )
        ).statusCode,
      ).toBe(400);
    },
  );
  it(
    kind +
      ': rejects invalid precision, dates, ranges, input shapes and nonfinite/negative amounts',
    async () => {
      const { w } = await shared(kind + ' validation'),
        path = planning(w) + '/' + kind;
      for (const changes of [
        { amount: '0.001' },
        { amount: '-1' },
        { amount: '1e2' },
        { currency: 'GBP' },
        { unexpected: true },
        kind === 'savings'
          ? { startMonth: '2027-02', endMonth: '2027-01' }
          : { date: '2027-02-29' },
        kind === 'savings' ? { startMonth: '1900-00' } : { date: '1800-01-01' },
      ])
        expect(
          (await post('alex', path, { ...make(kind), ...changes })).statusCode,
        ).toBe(400);
    },
  );
  it(
    kind +
      ': enforces100 active including paused/completed and denies a restore at capacity in API and raw runtime',
    async () => {
      const { w } = await shared(kind + ' capacity'),
        path = planning(w) + '/' + kind;
      await owner.query(
        `INSERT INTO kompass.${table}(id,workspace_id,title,note,currency,amount,initial_payload,${kind === 'savings' ? 'start_month,paused' : 'due_date,completed'}) SELECT gen_random_uuid(),$1,'Kapacitet '||n,'','SEK',0,'{}',${kind === 'savings' ? "'2027-01',true" : "'2027-01-01',true"} FROM generate_series(1,100)n`,
        [w],
      );
      expect((await post('alex', path, make(kind))).json().code).toBe(
        'RANGE_TOO_LARGE',
      );
      const first = (await get('alex', planning(w))).json()[kind][0];
      const archived = await command(
        'alex',
        path + '/' + first.id + '/edit',
        change(kind, first, { archived: true }),
      );
      const extra = await command('alex', path, make(kind));
      expect(
        (
          await post(
            'alex',
            path + '/' + first.id + '/edit',
            change(kind, archived, { archived: false }),
          )
        ).json().code,
      ).toBe('RANGE_TOO_LARGE');
      await expect(
        withActor(runtime, people.alex!.id, (c) =>
          c.query(
            `UPDATE kompass.${table} SET archived=false,version=version+1 WHERE id=$1`,
            [first.id],
          ),
        ),
      ).rejects.toThrow();
      await command(
        'alex',
        path + '/' + extra.id + '/edit',
        change(kind, extra, { archived: true }),
      );
      await command(
        'alex',
        path + '/' + first.id + '/edit',
        change(kind, archived, { archived: false }),
      );
      expect((await get('alex', planning(w))).json()[kind]).toHaveLength(100);
    },
  );
  it(
    kind +
      ': paginates51 archived records with scoped cursors even after restoring the cursor',
    async () => {
      const { w } = await shared(kind + ' pages'),
        path = planning(w) + '/' + kind;
      await owner.query(
        `INSERT INTO kompass.${table}(id,workspace_id,title,note,currency,amount,initial_payload,archived,created_at,${kind === 'savings' ? 'start_month' : 'due_date'}) SELECT gen_random_uuid(),$1,'Arkiv '||n,'','SEK',0,'{}',true,'2026-01-01T00:00Z',${kind === 'savings' ? "'2027-01'" : "'2027-01-01'"} FROM generate_series(1,51)n`,
        [w],
      );
      const first = (await get('alex', path + '/archived')).json();
      expect(first.items).toHaveLength(50);
      const cursor = first.items[49];
      await command(
        'alex',
        path + '/' + cursor.id + '/edit',
        change(kind, cursor, { archived: false }),
      );
      const second = (
        await get('alex', path + '/archived?before=' + first.nextCursor)
      ).json();
      expect(second.items).toHaveLength(1);
      expect(
        new Set([...first.items, ...second.items].map((r) => r.id)).size,
      ).toBe(51);
      expect(
        (
          await get(
            'alex',
            planning(people.alex!.personalWorkspaceId) +
              '/' +
              kind +
              '/archived?before=' +
              first.nextCursor,
          )
        ).statusCode,
      ).toBe(404);
    },
  );
  it(
    kind +
      ': raw runtime cannot change identity, precision, version, currency, scope or delete',
    async () => {
      const { w } = await shared(kind + ' raw'),
        path = planning(w) + '/' + kind;
      const first = await command('alex', path, make(kind));
      const statements = [
        `UPDATE kompass.${table} SET amount=0.001,version=version+1 WHERE id=$1`,
        `UPDATE kompass.${table} SET amount=1 WHERE id=$1`,
        `UPDATE kompass.${table} SET currency='USD',version=version+1 WHERE id=$1`,
        `UPDATE kompass.${table} SET id=gen_random_uuid() WHERE id=$1`,
        `UPDATE kompass.${table} SET initial_payload='{}' WHERE id=$1`,
        `UPDATE kompass.${table} SET workspace_id='${people.bea!.personalWorkspaceId}' WHERE id=$1`,
        `DELETE FROM kompass.${table} WHERE id=$1`,
        kind === 'savings'
          ? `UPDATE kompass.${table} SET start_month='2027-02',end_month='2027-01',version=version+1 WHERE id=$1`
          : `UPDATE kompass.${table} SET due_date='infinity',version=version+1 WHERE id=$1`,
      ];
      for (const sql of statements)
        await expect(
          withActor(runtime, people.alex!.id, (c) => c.query(sql, [first.id])),
        ).rejects.toThrow();
      expect(
        await withActor(runtime, people.outsider!.id, (c) =>
          c.query(`SELECT * FROM kompass.${table} WHERE id=$1`, [first.id]),
        ),
      ).toMatchObject({ rowCount: 0 });
    },
  );
  it(
    kind +
      ': rechecks membership after waiting on group removal before write or replay',
    async () => {
      const { group, w } = await shared(kind + ' removal', true),
        path = planning(w) + '/' + kind,
        value = make(kind);
      await command('bea', path, value);
      const gate = await owner.connect();
      try {
        await gate.query('BEGIN');
        await gate.query(
          'SELECT id FROM kompass.groups WHERE id=$1 FOR UPDATE',
          [group],
        );
        const pending = post('bea', path, value);
        let blocked = false;
        for (let i = 0; i < 100; i++) {
          if (
            (
              await owner.query(
                "SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%lock_content_workspace%'",
              )
            ).rowCount
          ) {
            blocked = true;
            break;
          }
          await new Promise((r) => setTimeout(r, 10));
        }
        expect(blocked).toBe(true);
        await gate.query(
          'DELETE FROM kompass.group_members WHERE group_id=$1 AND user_id=$2',
          [group, people.bea!.id],
        );
        await gate.query('COMMIT');
        expect((await pending).statusCode).toBe(404);
        expect((await get('bea', planning(w))).statusCode).toBe(404);
      } finally {
        await gate.query('ROLLBACK');
        gate.release();
      }
    },
  );
}
it('separates personal/group/outsider access and selected-month versus overdue totals', async () => {
  const { w } = await shared('Monthly totals', true),
    root = planning(w);
  const today = (await get('alex', root)).json().context.today;
  await command('alex', root + '/savings', {
    ...make('savings'),
    amount: '0.10',
  });
  await command('bea', root + '/savings', {
    ...make('savings'),
    amount: '0.20',
  });
  await command('alex', root + '/expenses', {
    ...make('expenses'),
    date: '2000-01-01',
    amount: '0.15',
  });
  await command('alex', root + '/expenses', {
    ...make('expenses'),
    amount: '0.25',
    currency: 'EUR',
  });
  const view = (await get('bea', root + '?month=2027-01')).json();
  expect(view.totals).toEqual([
    {
      currency: 'SEK',
      monthlySavings: '0.30',
      plannedExpenses: '0.00',
      overdueExpenses: '0.15',
    },
    {
      currency: 'EUR',
      monthlySavings: '0.00',
      plannedExpenses: '0.25',
      overdueExpenses: today > '2027-01-15' ? '0.25' : '0.00',
    },
  ]);
  expect((await get('outsider', root)).statusCode).toBe(404);
  expect(
    (await get('bea', planning(people.alex!.personalWorkspaceId))).statusCode,
  ).toBe(404);
  expect(
    (await post('outsider', root + '/savings', make('savings'))).statusCode,
  ).toBe(404);
  expect((await app.inject({ url: root })).statusCode).toBe(401);
});
it('documents planning responses and typed errors in OpenAPI', async () => {
  const paths = (await app.inject('/openapi.json')).json().paths;
  for (const path of [
    '/api/workspaces/{id}/finance/planning',
    '/api/workspaces/{id}/finance/planning/savings',
  ]) {
    const operation = paths[path]?.get ?? paths[path]?.post;
    expect(operation).toBeDefined();
    for (const status of ['200', '400', '401', '403', '404', '409'])
      expect(operation.responses[status]).toBeDefined();
  }
});

for (const kind of ['savings', 'expenses'] as const) {
  it(
    kind + ': serializes competing member edits and final capacity slot',
    async () => {
      const { w } = await shared(kind + ' simultaneous', true),
        path = planning(w) + '/' + kind;
      const row = await command('alex', path, make(kind));
      const edits = await Promise.all([
        post(
          'alex',
          path + '/' + row.id + '/edit',
          change(kind, row, { title: 'Alex version' }),
        ),
        post(
          'bea',
          path + '/' + row.id + '/edit',
          change(kind, row, { title: 'Bea version' }),
        ),
      ]);
      expect(edits.map((r) => r.statusCode).sort()).toEqual([200, 409]);
      expect(edits.find((r) => r.statusCode === 200)!.json().version).toBe(2);
      const table = kind === 'savings' ? 'savings_plans' : 'planned_expenses';
      await owner.query(
        `INSERT INTO kompass.${table}(id,workspace_id,title,note,currency,amount,initial_payload,${kind === 'savings' ? 'start_month,paused' : 'due_date,completed'}) SELECT gen_random_uuid(),$1,'Samtidig '||n,'','SEK',0,'{}',${kind === 'savings' ? "'2027-01',true" : "'2027-01-01',true"} FROM generate_series(1,98)n`,
        [w],
      );
      const creates = await Promise.all([
        post('alex', path, make(kind, 'Alex ny')),
        post('bea', path, make(kind, 'Bea ny')),
      ]);
      expect(creates.map((r) => r.statusCode).sort()).toEqual([200, 400]);
      expect(creates.find((r) => r.statusCode === 400)!.json().code).toBe(
        'RANGE_TOO_LARGE',
      );
      expect((await get('alex', planning(w))).json()[kind]).toHaveLength(100);
    },
  );
}
