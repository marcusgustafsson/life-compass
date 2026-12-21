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
const name = 'kompass_reminders_' + randomUUID().replaceAll('-', '');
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
const endpoint = (w: string) => root(w) + '/reminders';
const input = (title = 'Min påminnelse') => ({
  id: randomUUID(),
  title,
  localStart: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
  timeZone: 'UTC',
  disambiguation: 'reject',
  weekStart: null,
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
async function enable(w: string, who = 'alex') {
  await command(who, root(w) + '/planning-settings', { timeZone: 'UTC' });
  return command(who, endpoint(w) + '/preferences', {
    enabled: true,
    expectedVersion: 0,
  });
}
async function snapshotLegacy() {
  return withActor(runtime, people.alex!.id, async (c) => {
    const result: Record<string, unknown> = {};
    for (const table of [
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
  const folder = await mkdtemp(join(tmpdir(), 'kompass-pre-reminders-'));
  try {
    await cp('packages/database/migrations', folder, { recursive: true });
    const path = join(folder, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 14,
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

it('upgrades from14 through the current journal without rewriting weekly history or recurrence', async () => {
  expect(await snapshotLegacy()).toEqual(beforeUpgrade);
  expect(
    Number(
      (await owner.query('SELECT count(*) FROM drizzle.__drizzle_migrations'))
        .rows[0].count,
    ),
  ).toBe(
    JSON.parse(
      await readFile('packages/database/migrations/meta/_journal.json', 'utf8'),
    ).entries.length,
  );
  expect((await owner.query('SELECT * FROM kompass.reminders')).rowCount).toBe(
    0,
  );
});
it('starts disabled without writing on reads and requires explicit own opt-in', async () => {
  const w = people.outsider!.personalWorkspaceId;
  expect((await get('outsider', endpoint(w))).json()).toEqual({
    preference: { enabled: false, version: 0 },
    reminders: [],
  });
  expect(
    (
      await owner.query(
        'SELECT * FROM kompass.reminder_preferences WHERE workspace_id=$1',
        [w],
      )
    ).rowCount,
  ).toBe(0);
  const context = await get('outsider', endpoint(w) + '/context');
  expect(context.statusCode).toBe(200);
  expect(context.json().localNow).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  expect(
    (
      await post('outsider', endpoint(w), {
        ...input(),
        timeZone: context.json().timeZone,
      })
    ).statusCode,
  ).toBe(409);
  await enable(w, 'outsider');
  const row = await command('outsider', endpoint(w), input());
  expect(row).toMatchObject({
    userId: people.outsider!.id,
    state: 'pending',
    attempts: 0,
    version: 1,
    sourceOffset: '+00:00',
  });
  expect((await app.inject(endpoint(w))).statusCode).toBe(401);
});
it('deduplicates unchanged create retries after edits and rejects changed identity payloads', async () => {
  const { w } = await shared('Återförsök');
  await enable(w);
  const original = input();
  const pair = await Promise.all([
    post('alex', endpoint(w), original),
    post('alex', endpoint(w), original),
  ]);
  expect(pair.map((r) => r.statusCode)).toEqual([200, 200]);
  expect(pair[0]!.json().id).toBe(pair[1]!.json().id);
  const changed = await command(
    'alex',
    endpoint(w) + '/' + original.id + '/edit',
    { ...original, title: 'Ändrad titel', expectedVersion: 1 },
  );
  expect(changed.version).toBe(2);
  expect((await command('alex', endpoint(w), original)).title).toBe(
    'Ändrad titel',
  );
  expect(
    (await post('alex', endpoint(w), { ...original, title: 'Annan begäran' }))
      .statusCode,
  ).toBe(409);
  const rows = (await get('alex', endpoint(w))).json().reminders;
  expect(rows).toHaveLength(1);
  const edits = await Promise.all(
    ['A', 'B'].map((title) =>
      post('alex', endpoint(w) + '/' + original.id + '/edit', {
        ...original,
        title,
        expectedVersion: 2,
      }),
    ),
  );
  expect(edits.map((r) => r.statusCode).sort()).toEqual([200, 409]);
});
it('keeps reminder preferences and text private between members of the same group', async () => {
  const { w } = await shared('Privata påminnelser', true);
  await enable(w);
  const created = await command('alex', endpoint(w), input('Endast min text'));
  expect((await get('alex', endpoint(w))).json().reminders).toHaveLength(1);
  expect((await get('bea', endpoint(w))).json()).toEqual({
    preference: { enabled: false, version: 0 },
    reminders: [],
  });
  await enable(w, 'bea');
  expect(
    (
      await post('bea', endpoint(w) + '/' + created.id + '/cancel', {
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(404);
  expect((await get('outsider', endpoint(w))).statusCode).toBe(404);
  expect(
    (await get('bea', endpoint(people.alex!.personalWorkspaceId))).statusCode,
  ).toBe(404);
  expect(
    (
      await post('bea', endpoint(w), {
        ...input(),
        recipientId: people.alex!.id,
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await withActor(runtime, people.bea!.id, (c) =>
        c.query('SELECT * FROM kompass.reminders WHERE workspace_id=$1', [w]),
      )
    ).rowCount,
  ).toBe(0);
});
it('cancels the outstanding queue on opt-out and never revives it on re-enable', async () => {
  const { w } = await shared('Avstängning');
  await enable(w);
  const body = input();
  const created = await command('alex', endpoint(w), body);
  expect(
    await command('alex', endpoint(w) + '/preferences', {
      enabled: false,
      expectedVersion: 1,
    }),
  ).toEqual({ enabled: false, version: 2 });
  expect((await get('alex', endpoint(w))).json().reminders).toEqual([]);
  expect(
    (
      await post('alex', endpoint(w) + '/' + created.id + '/edit', {
        ...body,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(409);
  await command('alex', endpoint(w) + '/preferences', {
    enabled: true,
    expectedVersion: 2,
  });
  expect((await get('alex', endpoint(w))).json().reminders).toEqual([]);
  const replay = await command('alex', endpoint(w), body);
  expect(replay.state).toBe('cancelled');
  const fresh = await command('alex', endpoint(w), input('Ny avsikt'));
  await command('alex', endpoint(w) + '/' + fresh.id + '/cancel', {
    expectedVersion: 1,
  });
  expect((await get('alex', endpoint(w))).json().reminders).toEqual([]);
});
it('cancels only the removed member and requires fresh opt-in after rejoining', async () => {
  const { group, w } = await shared('Lämna och återkomma', true);
  await enable(w);
  await enable(w, 'bea');
  const a = await command('alex', endpoint(w), input('Ägarens påminnelse'));
  const b = await command('bea', endpoint(w), input('Medlemmens påminnelse'));
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await get('bea', endpoint(w))).statusCode).toBe(404);
  expect(
    (await post('bea', endpoint(w), { ...input(), id: b.id })).statusCode,
  ).toBe(404);
  expect(
    (await get('alex', endpoint(w)))
      .json()
      .reminders.map((r: { id: string }) => r.id),
  ).toEqual([a.id]);
  await joinGroup(group);
  const again = (await get('bea', endpoint(w))).json();
  expect(again).toEqual({
    preference: { enabled: false, version: 2 },
    reminders: [],
  });
  expect(
    (
      await owner.query('SELECT state FROM kompass.reminders WHERE id=$1', [
        b.id,
      ])
    ).rows[0].state,
  ).toBe('cancelled');
});
it('enforces active limits and raw-role ownership, state and immutable identity boundaries', async () => {
  const { w } = await shared('Gränser', true);
  await enable(w);
  await withActor(runtime, people.alex!.id, (c) =>
    c.query(
      "INSERT INTO kompass.reminders(id,workspace_id,title,local_start,time_zone,disambiguation,due_at,source_offset,initial_payload) SELECT gen_random_uuid(),$1,'Punkt '||n,date_trunc('minute',clock_timestamp()+interval '1day') AT TIME ZONE 'UTC','UTC','reject',date_trunc('minute',clock_timestamp()+interval '1day'),'+00:00','{}'::jsonb FROM generate_series(1,100)n",
      [w],
    ),
  );
  const rows = (await get('alex', endpoint(w))).json().reminders;
  expect(rows).toHaveLength(100);
  expect((await post('alex', endpoint(w), input())).json().code).toBe(
    'RANGE_TOO_LARGE',
  );
  for (const sql of [
    'UPDATE kompass.reminders SET attempts=4 WHERE id=$1',
    "UPDATE kompass.reminders SET initial_payload='{}' WHERE id=$1",
    'UPDATE kompass.reminders SET user_id=gen_random_uuid() WHERE id=$1',
    "UPDATE kompass.reminders SET state='delivered',version=version+1 WHERE id=$1",
  ])
    await expect(
      withActor(runtime, people.alex!.id, (c) => c.query(sql, [rows[0].id])),
    ).rejects.toThrow();
  expect(
    (
      await withActor(runtime, people.bea!.id, (c) =>
        c.query(
          "UPDATE kompass.reminders SET title='Otillåtet',version=version+1 WHERE id=$1",
          [rows[0].id],
        ),
      )
    ).rowCount,
  ).toBe(0);
  await command('alex', endpoint(w) + '/' + rows[0].id + '/cancel', {
    expectedVersion: 1,
  });
  expect(
    (
      await withActor(runtime, people.alex!.id, (c) =>
        c.query(
          "UPDATE kompass.reminders SET state='pending',version=version+1 WHERE id=$1",
          [rows[0].id],
        ),
      )
    ).rowCount,
  ).toBe(0);
  expect(
    (await command('alex', endpoint(w), input('Plats efter avbokning'))).state,
  ).toBe('pending');
});
it('rejects stale zones, past or too distant schedules and keeps source timing on a title edit', async () => {
  const { w } = await shared('Tidsgränser');
  await enable(w);
  const body = input();
  const row = await command('alex', endpoint(w), body);
  await command('alex', root(w) + '/planning-settings', {
    timeZone: 'Europe/Stockholm',
  });
  expect((await post('alex', endpoint(w), input())).statusCode).toBe(409);
  const edited = await command('alex', endpoint(w) + '/' + row.id + '/edit', {
    ...body,
    title: 'Samma tid',
    expectedVersion: 1,
  });
  expect(edited.dueAt).toBe(row.dueAt);
  expect(edited.sourceOffset).toBe(row.sourceOffset);
  expect(edited.timeZone).toBe('UTC');
  for (const days of [-1, 367]) {
    const response = await post('alex', endpoint(w), {
      ...input(),
      timeZone: 'Europe/Stockholm',
      localStart: new Date(Date.now() + days * 86400000)
        .toISOString()
        .slice(0, 16),
    });
    expect(response.statusCode).toBe(400);
  }
});
it('rechecks membership after a held removal lock before accepting creation', async () => {
  const { group, w } = await shared('Samtidig borttagning', true);
  await enable(w, 'bea');
  const gate = await owner.connect();
  try {
    await gate.query('BEGIN');
    await gate.query('SELECT id FROM kompass.groups WHERE id=$1 FOR UPDATE', [
      group,
    ]);
    const request = post('bea', endpoint(w), input());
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
          'SELECT * FROM kompass.reminders WHERE workspace_id=$1',
          [w],
        )
      ).rowCount,
    ).toBe(0);
  } finally {
    await gate.query('ROLLBACK');
    gate.release();
  }
});

async function due(w: string, who = 'alex') {
  const row = await command(who, endpoint(w), input('Privat leverans'));
  await owner.query(
    "UPDATE kompass.reminders SET due_at=date_trunc('minute',clock_timestamp()-interval '1 minute'),local_start=date_trunc('minute',clock_timestamp()-interval '1 minute') AT TIME ZONE 'UTC',next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=$1",
    [row.id],
  );
  return row;
}
const deliver = async (id: string) =>
  (await worker.query('SELECT kompass.deliver_reminder($1) AS result', [id]))
    .rows[0].result;
it('restricts worker capabilities and delivers once after concurrent or lost responses', async () => {
  const { w } = await shared('Arbetarens behörigheter');
  await enable(w);
  const row = await due(w);
  const candidates = (
    await worker.query('SELECT * FROM kompass.due_reminder_ids(50)')
  ).rows;
  expect(candidates.some((r) => r.id === row.id)).toBe(true);
  expect(Object.keys(candidates[0])).toEqual(['id']);
  for (const sql of [
    'SELECT * FROM kompass.reminders',
    'SELECT * FROM kompass.users',
    "SELECT kompass.provision_identity('bad','bad','bad@example.test',true,'bad')",
    'SELECT kompass.request_reminder_retry($1,$1,1)',
  ])
    await expect(
      worker.query(sql, sql.includes('$1') ? [row.id] : undefined),
    ).rejects.toThrow();
  await expect(
    withActor(runtime, people.alex!.id, (c) =>
      c.query('SELECT kompass.deliver_reminder($1)', [row.id]),
    ),
  ).rejects.toThrow();
  await expect(
    worker.query('SELECT * FROM kompass.due_reminder_ids(51)'),
  ).rejects.toThrow();
  expect(
    (await Promise.all([deliver(row.id), deliver(row.id)])).sort(),
  ).toEqual(['delivered', 'skipped']);
  expect(await deliver(row.id)).toBe('skipped');
  const inbox = (await get('alex', endpoint(w) + '/inbox')).json();
  expect(inbox.items).toHaveLength(1);
  expect(inbox.items[0]).toMatchObject({
    title: row.title,
    reminderId: row.id,
    dismissed: false,
  });
  expect(
    (
      await owner.query(
        'SELECT state,attempts FROM kompass.reminders WHERE id=$1',
        [row.id],
      )
    ).rows[0],
  ).toEqual({ state: 'delivered', attempts: 0 });
});
it('rolls back partial delivery and retries 1/5/15/60 minutes before explicit owner retry', async () => {
  const { w } = await shared('Återhämtning', true);
  await enable(w);
  const row = await due(w);
  await owner.query(
    `CREATE FUNCTION kompass.fixture_fail_delivery() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='${row.id}' AND NEW.state='delivered' THEN RAISE EXCEPTION 'fictional failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fixture_fail_delivery BEFORE UPDATE ON kompass.reminders FOR EACH ROW EXECUTE FUNCTION kompass.fixture_fail_delivery()`,
  );
  try {
    for (let attempt = 1; attempt <= 5; attempt++) {
      expect(await deliver(row.id)).toBe(attempt === 5 ? 'failed' : 'retry');
      const saved = (
        await owner.query(
          'SELECT attempts,state,extract(epoch FROM(next_attempt_at-clock_timestamp())) AS delay FROM kompass.reminders WHERE id=$1',
          [row.id],
        )
      ).rows[0];
      expect(saved.attempts).toBe(attempt);
      expect(
        (
          await owner.query(
            'SELECT * FROM kompass.reminder_deliveries WHERE reminder_id=$1',
            [row.id],
          )
        ).rowCount,
      ).toBe(0);
      if (attempt < 5) {
        expect(Number(saved.delay)).toBeGreaterThan(
          [60, 300, 900, 3600][attempt - 1]! - 5,
        );
        expect(Number(saved.delay)).toBeLessThanOrEqual(
          [60, 300, 900, 3600][attempt - 1]!,
        );
        await owner.query(
          "UPDATE kompass.reminders SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE id=$1",
          [row.id],
        );
      } else expect(saved.delay).toBeNull();
    }
  } finally {
    await owner.query(
      'DROP TRIGGER fixture_fail_delivery ON kompass.reminders; DROP FUNCTION kompass.fixture_fail_delivery()',
    );
  }
  await expect(
    withActor(runtime, people.alex!.id, (c) =>
      c.query('SELECT kompass.request_reminder_retry($1,$2,NULL)', [w, row.id]),
    ),
  ).rejects.toThrow();
  const version = (await get('alex', endpoint(w))).json().reminders[0].version;
  expect(
    (
      await post('bea', endpoint(w) + '/' + row.id + '/retry', {
        expectedVersion: version,
      })
    ).statusCode,
  ).toBe(404);
  expect(
    (
      await post('alex', endpoint(w) + '/' + row.id + '/retry', {
        expectedVersion: version - 1,
      })
    ).statusCode,
  ).toBe(409);
  const retried = await command('alex', endpoint(w) + '/' + row.id + '/retry', {
    expectedVersion: version,
  });
  expect(retried).toMatchObject({ state: 'pending', attempts: 0 });
  expect(await deliver(row.id)).toBe('delivered');
  expect(await deliver(row.id)).toBe('skipped');
});
it('orders opt-out and member removal before delivery and never revives cancelled candidates', async () => {
  for (const removal of [false, true]) {
    const { w, group } = await shared('Samtidig leverans', true);
    await enable(w, 'bea');
    const row = await due(w, 'bea');
    const gate = await owner.connect();
    try {
      await gate.query('BEGIN');
      await gate.query('SELECT id FROM kompass.groups WHERE id=$1 FOR UPDATE', [
        group,
      ]);
      const delivery = deliver(row.id).catch((error) => ({ error }));
      let blocked = false;
      for (let i = 0; i < 100; i++) {
        if (
          (
            await owner.query(
              "SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND query LIKE '%SELECT kompass.deliver_reminder%'",
            )
          ).rowCount
        ) {
          blocked = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(blocked).toBe(true);
      if (removal)
        await gate.query(
          'DELETE FROM kompass.group_members WHERE group_id=$1 AND user_id=$2',
          [group, people.bea!.id],
        );
      else
        await gate.query(
          'UPDATE kompass.reminder_preferences SET enabled=false,version=version+1 WHERE workspace_id=$1 AND user_id=$2',
          [w, people.bea!.id],
        );
      await gate.query('COMMIT');
      expect(await delivery).toBe('skipped');
      expect(
        (
          await owner.query(
            'SELECT * FROM kompass.reminder_deliveries WHERE reminder_id=$1',
            [row.id],
          )
        ).rowCount,
      ).toBe(0);
      if (removal) await joinGroup(group);
      await command('bea', endpoint(w) + '/preferences', {
        enabled: true,
        expectedVersion: 2,
      });
      expect(await deliver(row.id)).toBe('skipped');
    } finally {
      await gate.query('ROLLBACK');
      gate.release();
    }
  }
});
it('keeps inbox private, immutable and dismissible with scoped bounded history cursors', async () => {
  const { w } = await shared('Privat inkorg', true);
  await enable(w);
  await enable(w, 'bea');
  const first = await due(w);
  await deliver(first.id);
  const other = await due(w, 'bea');
  await deliver(other.id);
  const own = (await get('alex', endpoint(w) + '/inbox')).json().items[0];
  const foreign = (await get('bea', endpoint(w) + '/inbox')).json().items[0];
  expect(
    (await post('bea', endpoint(w) + '/deliveries/' + own.id + '/dismiss', {}))
      .statusCode,
  ).toBe(404);
  expect(
    (await get('alex', endpoint(w) + '/inbox?before=' + foreign.id)).statusCode,
  ).toBe(404);
  await command('alex', endpoint(w) + '/deliveries/' + own.id + '/dismiss', {});
  await command('alex', endpoint(w) + '/deliveries/' + own.id + '/dismiss', {});
  expect((await get('alex', endpoint(w) + '/inbox')).json().items).toEqual([]);
  expect(
    (await get('alex', endpoint(w) + '/inbox?includeDismissed=true')).json()
      .items[0].dismissed,
  ).toBe(true);
  for (const sql of [
    "UPDATE kompass.reminder_deliveries SET title='changed' WHERE id=$1",
    'UPDATE kompass.reminder_deliveries SET dismissed=false WHERE id=$1',
    'DELETE FROM kompass.reminder_deliveries WHERE id=$1',
  ])
    await expect(
      withActor(runtime, people.alex!.id, (c) => c.query(sql, [own.id])),
    ).rejects.toThrow();
  // More than one page with equal delivery timestamps exercises the UUID tie-breaker.
  for (let i = 0; i < 51; i++) {
    if (i % 20 === 0) remoteAddress = '127.0.0.' + ++nextAddress;
    const row = await due(w);
    await deliver(row.id);
  }
  await owner.query(
    "UPDATE kompass.reminder_deliveries SET delivered_at='2026-01-01T00:00:00Z' WHERE workspace_id=$1 AND user_id=$2",
    [w, people.alex!.id],
  );
  const a = (await get('alex', endpoint(w) + '/inbox')).json();
  expect(a.items).toHaveLength(50);
  expect(a.nextCursor).toBeTruthy();
  const b = (
    await get('alex', endpoint(w) + '/inbox?before=' + a.nextCursor)
  ).json();
  expect(b.items).toHaveLength(1);
  expect(b.nextCursor).toBeNull();
  expect(new Set([...a.items, ...b.items].map((r) => r.id)).size).toBe(51);
});
it('rejects an existing worker with unexpected grants or ownership without reconfiguring it', async () => {
  const { assertWorkerRole } =
    await import('../../../packages/database/src/reminder-worker');
  const { ensureLocalRoles } =
    await import('../../../packages/database/src/local-roles');
  const check = async () => {
    await expect(assertWorkerRole(worker)).rejects.toThrow(
      'UNSAFE_DATABASE_ROLE',
    );
    await expect(ensureLocalRoles(owner)).rejects.toThrow(
      'UNSAFE_DATABASE_ROLE',
    );
  };
  await expect(assertWorkerRole(worker)).resolves.toBeUndefined();
  for (const [grant, revoke] of [
    [
      'GRANT SELECT ON kompass.reminders TO kompass_worker',
      'REVOKE SELECT ON kompass.reminders FROM kompass_worker',
    ],
    [
      'GRANT UPDATE(title) ON kompass.reminders TO kompass_worker',
      'REVOKE UPDATE(title) ON kompass.reminders FROM kompass_worker',
    ],
    [
      'GRANT EXECUTE ON FUNCTION kompass.provision_identity(text,text,text,boolean,text) TO kompass_worker',
      'REVOKE EXECUTE ON FUNCTION kompass.provision_identity(text,text,text,boolean,text) FROM kompass_worker',
    ],
    [
      'CREATE SCHEMA worker_owned AUTHORIZATION kompass_worker',
      'DROP SCHEMA worker_owned',
    ],
    [
      'GRANT CREATE ON SCHEMA kompass TO kompass_worker',
      'REVOKE CREATE ON SCHEMA kompass FROM kompass_worker',
    ],
  ]) {
    await owner.query(grant!);
    try {
      await check();
    } finally {
      await owner.query(revoke!);
    }
    await expect(assertWorkerRole(worker)).resolves.toBeUndefined();
  }
  const originalOwner = (
    await owner.query(
      'SELECT pg_get_userbyid(datdba) AS name FROM pg_database WHERE datname=current_database()',
    )
  ).rows[0].name as string;
  await owner.query(`ALTER DATABASE "${name}" OWNER TO kompass_worker`);
  try {
    await check();
  } finally {
    await owner.query(
      `ALTER DATABASE "${name}" OWNER TO "${originalOwner.replaceAll('"', '""')}"`,
    );
  }
  await expect(assertWorkerRole(worker)).resolves.toBeUndefined();
});
