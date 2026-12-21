import { createRecurrenceStore } from '@kompass/database/recurrence';
import { recurrenceInput } from '@kompass/contracts/recurrence';
import type { Task } from '@kompass/contracts/everyday';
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
const admin = new pg.Pool({ connectionString: base }),
  name = 'kompass_recurrence_' + randomUUID().replaceAll('-', ''),
  origin = 'http://localhost:5173';
let runtime: pg.Pool,
  app: ReturnType<typeof buildApp>,
  store: ReturnType<typeof createGroupStore>,
  migrationUrl: string;
let remoteAddress = '127.0.0.1',
  nextAddress = 1;
const identities: Record<
  string,
  { id: string; personalWorkspaceId: string; cookie: string }
> = {};
let legacyTask: string,
  legacyEvent: string,
  legacyGoal: string,
  beforeUpgrade: unknown;
beforeEach(() => {
  remoteAddress = '127.0.0.' + ++nextAddress;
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
const root = (person: string) =>
  '/api/workspaces/' + identities[person]!.personalWorkspaceId;
const task = (start = '2090-01-01', until = '2090-01-03') => ({
  kind: 'task',
  template: {
    title: 'Vattna växter',
    plannedDate: start,
    dueDate: start,
    checklist: ['Fyll kannan', 'Vattna'],
  },
  rule: { frequency: 'daily', interval: 1, until },
});
const event = (start = '2090-01-01T10:00', until = '2090-01-03') => ({
  kind: 'event',
  template: {
    title: 'Gemensam stund',
    description: '',
    location: 'Hemma',
    category: 'recovery',
    participantIds: [] as string[],
    kind: 'timed',
    localStart: start,
    timeZone: 'Europe/Stockholm',
    durationMinutes: 60,
    disambiguation: 'reject',
  },
  rule: { frequency: 'daily', interval: 1, until },
});
async function shared(label: string) {
  const group = await store.create(identities.alex!.id, label);
  return {
    group,
    id: (await store.detail(identities.alex!.id, group))!.workspaceId,
  };
}
async function preview(person: string, p: string, input: object) {
  const r = await post(person, p + '/recurrence/preview', input);
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
}
async function create(person: string, p: string, input: object) {
  const expectedPreview = await preview(person, p, input);
  const body = { requestId: randomUUID(), input, expectedPreview };
  const r = await post(person, p + '/recurrence', body);
  expect(r.statusCode, r.body).toBe(200);
  return { row: r.json(), body };
}
beforeAll(async () => {
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  migrationUrl = url.toString();
  const folder = await mkdtemp(join(tmpdir(), 'kompass-pre-recurrence-'));
  try {
    await cp('packages/database/migrations', folder, { recursive: true });
    const path = join(folder, 'meta/_journal.json'),
      journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.filter(
      (e: { idx: number }) => e.idx <= 12,
    );
    await writeFile(path, JSON.stringify(journal));
    await migrateDatabase(migrationUrl, { migrationsFolder: folder });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtime = new pg.Pool({ connectionString: url.toString(), max: 4 });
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
    const initial = await app.inject('/api/session'),
      cookie = String(initial.headers['set-cookie']).split(';')[0]!;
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
  const goal = await post('alex', root('alex') + '/goals', {
    type: 'qualitative',
    title: 'Äldre riktning',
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
  expect(goal.statusCode).toBe(200);
  legacyGoal = goal.json().id;
  await withActor(runtime, identities.alex!.id, async (c) => {
    const w = identities.alex!.personalWorkspaceId;
    legacyTask = (
      await c.query(
        "INSERT INTO kompass.tasks(workspace_id,title,description,priority,status,planned_date,goal_id,checklist,completed_at) VALUES($1,'Befintlig klar uppgift','','normal','completed','2026-01-01',$2,$3,'2026-01-01T12:00Z') RETURNING id",
        [
          w,
          legacyGoal,
          JSON.stringify([
            { id: randomUUID(), text: 'Redan gjort', done: true },
          ]),
        ],
      )
    ).rows[0].id;
    legacyEvent = (
      await c.query(
        "INSERT INTO kompass.calendar_events(workspace_id,title,description,location,category,kind,local_start,time_zone,duration_minutes,disambiguation,start_at,end_at) VALUES($1,'Gemensam stund','','Hemma','recovery','timed','2090-01-01T10:00','Europe/Stockholm',60,'reject','2090-01-01T09:00Z','2090-01-01T10:00Z') RETURNING id",
        [w],
      )
    ).rows[0].id;
    await c.query(
      "INSERT INTO kompass.calendar_event_participants(workspace_id,event_id,user_id,recorded_name) VALUES($1,$2,$3,'alex')",
      [w, legacyEvent, identities.alex!.id],
    );
  });
  beforeUpgrade = await withActor(runtime, identities.alex!.id, async (c) => ({
    goal: (
      await c.query(
        'SELECT row_to_json(g) AS row FROM kompass.goals g WHERE id=$1',
        [legacyGoal],
      )
    ).rows[0].row,
    task: (
      await c.query(
        'SELECT row_to_json(t) AS row FROM kompass.tasks t WHERE id=$1',
        [legacyTask],
      )
    ).rows[0].row,
    event: (
      await c.query(
        'SELECT row_to_json(e) AS row FROM kompass.calendar_events e WHERE id=$1',
        [legacyEvent],
      )
    ).rows[0].row,
    participants: (
      await c.query(
        'SELECT user_id,recorded_name FROM kompass.calendar_event_participants WHERE event_id=$1',
        [legacyEvent],
      )
    ).rows,
  }));
  await migrateDatabase(migrationUrl);
});
afterAll(async () => {
  await app?.close();
  await runtime?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});
it('upgrades the existing calendar and completed checklist data without rewriting it', async () => {
  await withActor(runtime, identities.alex!.id, async (c) => {
    expect(
      (await c.query("SELECT to_regclass('kompass.recurrence_series') AS name"))
        .rows[0].name,
    ).not.toBeNull();
    expect({
      goal: (
        await c.query(
          'SELECT row_to_json(g) AS row FROM kompass.goals g WHERE id=$1',
          [legacyGoal],
        )
      ).rows[0].row,
      task: (
        await c.query(
          'SELECT row_to_json(t) AS row FROM kompass.tasks t WHERE id=$1',
          [legacyTask],
        )
      ).rows[0].row,
      event: (
        await c.query(
          'SELECT row_to_json(e) AS row FROM kompass.calendar_events e WHERE id=$1',
          [legacyEvent],
        )
      ).rows[0].row,
      participants: (
        await c.query(
          'SELECT user_id,recorded_name FROM kompass.calendar_event_participants WHERE event_id=$1',
          [legacyEvent],
        )
      ).rows,
    }).toEqual(beforeUpgrade);
  });
  expect(
    (
      await get('alex', root('alex') + '/calendar/events/' + legacyEvent)
    ).json(),
  ).toMatchObject({
    title: 'Gemensam stund',
    participants: [{ id: identities.alex!.id, name: 'alex' }],
  });
});
it('creates independent planned occurrences and returns the same series for concurrent retries', async () => {
  const w = await shared('Återkommande uppgifter'),
    p = '/api/workspaces/' + w.id,
    input = task();
  const expectedPreview = await preview('alex', p, input);
  expect(
    expectedPreview.occurrences.map((x: { date: string }) => x.date),
  ).toEqual(['2090-01-01', '2090-01-02', '2090-01-03']);
  const body = { requestId: randomUUID(), input, expectedPreview };
  const results = await Promise.all([
    post('alex', p + '/recurrence', body),
    post('alex', p + '/recurrence', body),
  ]);
  for (const r of results) expect(r.statusCode, r.body).toBe(200);
  expect(results[0]!.json().id).toBe(results[1]!.json().id);
  const rows = (await get('alex', p + '/tasks')).json().tasks;
  expect(rows).toHaveLength(3);
  expect(
    rows.map((x: { plannedDate: string }) => x.plannedDate).sort(),
  ).toEqual(['2090-01-01', '2090-01-02', '2090-01-03']);
  expect(
    new Set(
      rows.flatMap((x: { checklist: { id: string }[] }) =>
        x.checklist.map((c) => c.id),
      ),
    ).size,
  ).toBe(6);
  for (const row of rows)
    expect(row).toMatchObject({
      status: 'planned',
      parentId: null,
      completedAt: null,
      checklist: [
        { text: 'Fyll kannan', done: false },
        { text: 'Vattna', done: false },
      ],
    });
  expect(
    (await get('alex', p + '/recurrence/' + results[0]!.json().id)).json(),
  ).toMatchObject({ kind: 'task', version: 1, generation: 1 });
  expect(
    (
      await post('alex', p + '/recurrence', {
        ...body,
        input: { ...input, template: { ...input.template, title: 'Annat' } },
      })
    ).statusCode,
  ).toBe(409);
});
it('rejects changed previews before creating any series or child records', async () => {
  const w = await shared('Förhandsvisning'),
    p = '/api/workspaces/' + w.id,
    input = task();
  const shown = await preview('alex', p, input);
  const r = await post('alex', p + '/recurrence', {
    requestId: randomUUID(),
    input,
    expectedPreview: { ...shown, occurrences: shown.occurrences.slice(1) },
  });
  expect(r.statusCode).toBe(409);
  expect(r.json().code).toBe('PREVIEW_CHANGED');
  expect(
    (
      await post(
        'alex',
        p + '/recurrence/preview',
        task('2000-01-01', '2000-01-03'),
      )
    ).statusCode,
  ).toBe(400);
  expect((await get('alex', p + '/tasks')).json().tasks).toEqual([]);
  expect((await get('alex', p + '/recurrence')).json().series).toEqual([]);
});
it('shows DST skips and blocks an empty or ambiguous series without partial writes', async () => {
  const w = await shared('Sommartid'),
    p = '/api/workspaces/' + w.id;
  const input = event('2090-03-25T02:30', '2090-03-27'),
    shown = await preview('alex', p, input);
  expect(shown.skipped).toEqual([
    { candidate: '2090-03-26', reason: 'nonexistent_time' },
  ]);
  expect(shown.occurrences).toHaveLength(2);
  await create('alex', p, input);
  const empty = event('2090-03-26T02:30', '2090-03-26'),
    emptyPreview = await preview('alex', p, empty);
  expect(emptyPreview.occurrences).toHaveLength(0);
  expect(
    (
      await post('alex', p + '/recurrence', {
        requestId: randomUUID(),
        input: empty,
        expectedPreview: emptyPreview,
      })
    ).statusCode,
  ).toBe(400);
  const ambiguous = await post(
    'alex',
    p + '/recurrence/preview',
    event('2090-10-28T02:30', '2090-10-30'),
  );
  expect(ambiguous.statusCode).toBe(400);
  expect(ambiguous.json().code).toBe('AMBIGUOUS_LOCAL_TIME');
  await withActor(runtime, identities.alex!.id, async (c) =>
    expect(
      (
        await c.query(
          'SELECT count(*)::int AS n FROM kompass.calendar_events WHERE workspace_id=$1',
          [w.id],
        )
      ).rows[0].n,
    ).toBe(2),
  );
});
it('rechecks current members and references and never exposes private series', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    w = await shared('Deltagare'),
    p = '/api/workspaces/' + w.id;
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, w.group, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const input = event();
  input.template.participantIds = [b.id];
  const shown = await preview('alex', p, input);
  await store.removeMember(a.id, w.group, b.id);
  expect(
    (
      await post('alex', p + '/recurrence', {
        requestId: randomUUID(),
        input,
        expectedPreview: shown,
      })
    ).statusCode,
  ).toBe(400);
  expect((await get('alex', p + '/recurrence')).json().series).toEqual([]);
  const project = (
    await post('alex', root('alex') + '/projects', { title: 'Privat projekt' })
  ).json();
  expect(
    (
      await post('alex', p + '/recurrence/preview', {
        ...task(),
        template: { ...task().template, projectId: project.id },
      })
    ).statusCode,
  ).toBe(400);
  const privateSeries = await create('alex', root('alex'), task());
  expect(
    (await post('bea', root('alex') + '/recurrence', privateSeries.body))
      .statusCode,
  ).toBe(404);
  expect(
    (await get('bea', root('alex') + '/recurrence/' + privateSeries.row.id))
      .statusCode,
  ).toBe(404);
  expect((await get('outsider', p + '/recurrence')).statusCode).toBe(404);
  expect((await get('bea', p + '/recurrence')).statusCode).toBe(404);
});
it('enforces raw RLS and same-workspace immutable occurrence and request references', async () => {
  const a = identities.alex!,
    w = await shared('Direktdatabas'),
    p = '/api/workspaces/' + w.id;
  const first = await create('alex', p, task()),
    other = await create('alex', root('alex'), task());
  const own = await withActor(runtime, a.id, async (c) => ({
    occurrences: (
      await c.query(
        'SELECT * FROM kompass.recurrence_occurrences WHERE workspace_id=$1',
        [w.id],
      )
    ).rows,
    requests: (
      await c.query(
        'SELECT * FROM kompass.recurrence_requests WHERE workspace_id=$1',
        [w.id],
      )
    ).rows,
    privateChild: (
      await c.query(
        'SELECT task_id FROM kompass.recurrence_occurrences WHERE series_id=$1',
        [other.row.id],
      )
    ).rows[0].task_id,
  }));
  expect(own.occurrences).toHaveLength(3);
  expect(own.requests).toHaveLength(1);
  await withActor(runtime, identities.outsider!.id, async (c) => {
    for (const table of [
      'recurrence_series',
      'recurrence_occurrences',
      'recurrence_requests',
    ])
      expect(
        (
          await c.query(
            `SELECT * FROM kompass.${table} WHERE workspace_id=$1`,
            [w.id],
          )
        ).rows,
      ).toEqual([]);
  });
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        'UPDATE kompass.recurrence_series SET workspace_id=$1 WHERE id=$2',
        [a.personalWorkspaceId, first.row.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        'UPDATE kompass.recurrence_occurrences SET scheduled_date=$1 WHERE series_id=$2',
        ['2090-01-10', first.row.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query('DELETE FROM kompass.recurrence_requests WHERE series_id=$1', [
        first.row.id,
      ]),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        "INSERT INTO kompass.recurrence_occurrences(workspace_id,series_id,kind,generation,scheduled_date,task_id,baseline_version) VALUES($1,$2,'task',2,'2090-01-10',$3,1)",
        [w.id, first.row.id, own.privateChild],
      ),
    ),
  ).rejects.toMatchObject({ code: '23503' });
});
it('creates366 occurrences with independent checklist identity inside the bounded horizon', async () => {
  const w = await shared('Helt år'),
    p = '/api/workspaces/' + w.id;
  await create('alex', p, task('2090-01-01', '2091-01-01'));
  const rows = (await get('alex', p + '/tasks')).json().tasks;
  expect(rows).toHaveLength(366);
  expect(
    new Set(
      rows.flatMap((x: { checklist: { id: string }[] }) =>
        x.checklist.map((c) => c.id),
      ),
    ).size,
  ).toBe(732);
});
it('rolls back the series, earlier children and retry record when later materialization fails', async () => {
  const w = await shared('Atomisk kontroll'),
    p = '/api/workspaces/' + w.id,
    input = task();
  const expectedPreview = await preview('alex', p, input),
    owner = new pg.Pool({ connectionString: migrationUrl });
  try {
    await owner.query(
      "CREATE FUNCTION kompass.test_reject_second_occurrence() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected materialization failure'; END $$; CREATE TRIGGER reject_second_occurrence BEFORE INSERT ON kompass.recurrence_occurrences FOR EACH ROW WHEN(NEW.scheduled_date='2090-01-02'::date) EXECUTE FUNCTION kompass.test_reject_second_occurrence()",
    );
    const response = await post('alex', p + '/recurrence', {
      requestId: randomUUID(),
      input,
      expectedPreview,
    });
    expect(response.statusCode).toBe(503);
    expect(response.json().code).toBe('UNAVAILABLE');
    expect((await get('alex', p + '/tasks')).json().tasks).toEqual([]);
    expect((await get('alex', p + '/recurrence')).json().series).toEqual([]);
    await withActor(runtime, identities.alex!.id, async (c) =>
      expect(
        (
          await c.query(
            'SELECT * FROM kompass.recurrence_requests WHERE workspace_id=$1',
            [w.id],
          )
        ).rows,
      ).toEqual([]),
    );
  } finally {
    await owner.query(
      'DROP TRIGGER IF EXISTS reject_second_occurrence ON kompass.recurrence_occurrences; DROP FUNCTION IF EXISTS kompass.test_reject_second_occurrence()',
    );
    await owner.end();
  }
});
const tasks = async (p: string) =>
  (await get('alex', p + '/tasks')).json().tasks as Task[];
async function editTask(p: string, row: Task, changes: object) {
  const r = await post('alex', p + '/tasks/' + row.id + '/edit', {
    ...row,
    expectedVersion: row.version,
    ...changes,
  });
  expect(r.statusCode, r.body).toBe(200);
  return r.json() as Task;
}
async function changePreview(
  person: string,
  p: string,
  id: string,
  value: object,
) {
  const r = await post(
    person,
    p + '/recurrence/' + id + '/preview-change',
    value,
  );
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
}
async function change(person: string, p: string, id: string, value: object) {
  const expectedPreview = await changePreview(person, p, id, value),
    body = { ...value, requestId: randomUUID(), expectedPreview };
  const r = await post(person, p + '/recurrence/' + id + '/change', body);
  expect(r.statusCode, r.body).toBe(200);
  return { row: r.json(), body, preview: expectedPreview };
}
it('changes and stops only untouched future tasks while preserving completion, moved/cancelled exceptions and restored history', async () => {
  const w = await shared('Ändra framtiden'),
    p = '/api/workspaces/' + w.id,
    { row: series } = await create('alex', p, task('2090-01-01', '2090-01-07'));
  const rows = await tasks(p),
    on = (date: string) => rows.find((t) => t.plannedDate === date)!;
  expect(on('2090-01-01')).toMatchObject({
    seriesId: series.id,
    occurrenceDate: '2090-01-01',
  });
  const completed = await editTask(p, on('2090-01-02'), {
    status: 'completed',
    checklist: on('2090-01-02').checklist.map((c) => ({ ...c, done: true })),
  });
  const moved = await editTask(p, on('2090-01-03'), {
    title: 'Mitt undantag',
    plannedDate: '2090-01-10',
  });
  const cancelled = await editTask(p, on('2090-01-04'), { archived: true });
  const next = task('2090-01-02', '2090-01-08');
  next.template.title = 'Ny rytm';
  const result = await change('alex', p, series.id, {
    expectedVersion: 1,
    from: '2090-01-02',
    input: next,
  });
  expect(result.preview.cancel.map((x: { id: string }) => x.id).sort()).toEqual(
    [on('2090-01-05').id, on('2090-01-06').id, on('2090-01-07').id].sort(),
  );
  expect(
    result.preview.occurrences.map((x: { date: string }) => x.date),
  ).toEqual(['2090-01-05', '2090-01-06', '2090-01-07', '2090-01-08']);
  const after = await tasks(p);
  expect(after).toHaveLength(11);
  for (const row of [completed, moved, cancelled])
    expect(after.find((t) => t.id === row.id)).toEqual(row);
  expect(after.find((t) => t.id === on('2090-01-01').id)).toEqual(
    on('2090-01-01'),
  );
  expect(
    (
      await post(
        'alex',
        p + '/recurrence/' + series.id + '/change',
        result.body,
      )
    ).statusCode,
  ).toBe(200);
  expect(await tasks(p)).toHaveLength(11);
  const stopped = await change('alex', p, series.id, {
    expectedVersion: 2,
    from: '2090-01-02',
    input: null,
  });
  expect(stopped.preview.cancel).toHaveLength(4);
  expect(stopped.row).toMatchObject({ version: 3, stoppedFrom: '2090-01-02' });
  const retired = (await tasks(p)).find((t) => t.id === on('2090-01-05').id)!;
  const restored = await editTask(p, retired, { archived: false });
  const resumed = await change('alex', p, series.id, {
    expectedVersion: 3,
    from: '2090-01-02',
    input: next,
  });
  expect(resumed.preview.preserved.map((x: { id: string }) => x.id)).toContain(
    restored.id,
  );
  expect(
    resumed.preview.occurrences.map((x: { date: string }) => x.date),
  ).toEqual(['2090-01-06', '2090-01-07', '2090-01-08']);
  expect((await tasks(p)).find((t) => t.id === restored.id)).toEqual(restored);
  expect(resumed.row).toMatchObject({ version: 4, stoppedFrom: null });
});
it('preserves timed appointments belonging to workspace today or already started across a midnight rollback', async () => {
  for (const fixture of [
    {
      name: 'Datumsgräns',
      zone: 'UTC',
      source: 'Pacific/Kiritimati',
      start: '2090-01-02T00:30',
      until: '2090-01-03',
      initial: '2089-12-31T12:00:00Z',
      now: '2090-01-01T09:00:00Z',
      from: '2090-01-02',
      preserved: '2090-01-02',
    },
    {
      name: 'Återvändande midnatt',
      zone: 'America/St_Johns',
      source: 'UTC',
      start: '2009-11-01T02:30',
      until: '2009-11-02',
      initial: '2009-10-30T12:00:00Z',
      now: '2009-11-01T02:45:00Z',
      from: '2009-11-01',
      preserved: '2009-11-01',
    },
  ]) {
    const w = await shared(fixture.name),
      p = '/api/workspaces/' + w.id;
    expect(
      (await post('alex', p + '/planning-settings', { timeZone: fixture.zone }))
        .statusCode,
    ).toBe(200);
    let clock = new Date(fixture.initial);
    const service = createRecurrenceStore(runtime, () => clock);
    const seed = event(fixture.start, fixture.until);
    seed.template.timeZone = fixture.source;
    seed.template.durationMinutes = 1;
    const input = recurrenceInput.parse(seed),
      shown = await service.preview(identities.alex!.id, w.id, input);
    const series = await service.create(identities.alex!.id, w.id, {
      requestId: randomUUID(),
      input,
      expectedPreview: shown,
    });
    clock = new Date(fixture.now);
    const preview = await service.previewChange(
      identities.alex!.id,
      w.id,
      series.id,
      { expectedVersion: 1, from: fixture.from, input },
    );
    expect(preview.preserved).toMatchObject([
      { date: fixture.preserved, reason: 'past' },
    ]);
    expect(preview.cancel).toHaveLength(1);
    expect(preview.occurrences).toHaveLength(1);
  }
});
it('rejects a stale child snapshot after waiting behind a concurrent occurrence edit', async () => {
  const w = await shared('Samtidig ändring'),
    p = '/api/workspaces/' + w.id,
    { row: series } = await create('alex', p, task());
  const input = { expectedVersion: 1, from: '2090-01-01', input: null };
  const expectedPreview = await changePreview('alex', p, series.id, input),
    body = { ...input, requestId: randomUUID(), expectedPreview };
  const row = (await tasks(p))[0]!;
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>((r) => (release = r)),
    arrived = new Promise<void>((r) => (started = r));
  const held = withActor(runtime, identities.alex!.id, async (c) => {
    await c.query('SELECT kompass.lock_content_workspace($1)', [w.id]);
    await c.query(
      "UPDATE kompass.tasks SET title='Samtidigt personligt val',version=version+1 WHERE id=$1",
      [row.id],
    );
    started();
    await gate;
  });
  await arrived;
  const pending = post(
    'alex',
    p + '/recurrence/' + series.id + '/change',
    body,
  );
  try {
    let waiting = false;
    for (let n = 0; n < 100; n++) {
      waiting = (
        await admin.query(
          "SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE datname=$1 AND wait_event_type='Lock') AS waiting",
          [name],
        )
      ).rows[0].waiting;
      if (waiting) break;
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(waiting).toBe(true);
  } finally {
    release();
    await held;
  }
  const response = await pending;
  expect(response.statusCode).toBe(409);
  expect(response.json().code).toBe('PREVIEW_CHANGED');
  expect((await tasks(p)).find((t) => t.id === row.id)).toMatchObject({
    title: 'Samtidigt personligt val',
    archived: false,
    version: 2,
  });
  expect(
    (await get('alex', p + '/recurrence/' + series.id)).json().version,
  ).toBe(1);
});
it('validates cutovers and series kind and checks membership before replaying a successful change', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    w = await shared('Behörig ändring'),
    p = '/api/workspaces/' + w.id;
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, w.group, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const { row: series } = await create('alex', p, task());
  for (const input of [
    { expectedVersion: 1, from: '2000-01-01', input: null },
    {
      expectedVersion: 1,
      from: '2090-01-02',
      input: task('2090-01-01', '2090-01-03'),
    },
    { expectedVersion: 1, from: '2090-01-01', input: event() },
  ])
    expect(
      (
        await post(
          'alex',
          p + '/recurrence/' + series.id + '/preview-change',
          input,
        )
      ).statusCode,
    ).toBe(400);
  const changed = await change('bea', p, series.id, {
    expectedVersion: 1,
    from: '2090-01-01',
    input: null,
  });
  expect(
    (
      await post('alex', p + '/recurrence/' + series.id + '/preview-change', {
        expectedVersion: 1,
        from: '2090-01-01',
        input: null,
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (
      await post('alex', p + '/recurrence/' + series.id + '/change', {
        ...changed.body,
        from: '2090-01-02',
      })
    ).statusCode,
  ).toBe(409);
  await store.removeMember(a.id, w.group, b.id);
  expect(
    (
      await post(
        'bea',
        p + '/recurrence/' + series.id + '/change',
        changed.body,
      )
    ).statusCode,
  ).toBe(404);
  expect(
    (await get('outsider', p + '/recurrence/' + series.id)).statusCode,
  ).toBe(404);
});
it('rejects a future replacement that would create a new appointment on workspace today', async () => {
  const w = await shared('Framtiden i lokal tid');
  await post('alex', '/api/workspaces/' + w.id + '/planning-settings', {
    timeZone: 'UTC',
  });
  const service = createRecurrenceStore(
    runtime,
    () => new Date('2090-01-01T09:00:00Z'),
  );
  const seed = event('2090-01-02T00:30', '2090-01-03');
  seed.template.timeZone = 'UTC';
  const input = recurrenceInput.parse(seed),
    shown = await service.preview(identities.alex!.id, w.id, input);
  const series = await service.create(identities.alex!.id, w.id, {
    requestId: randomUUID(),
    input,
    expectedPreview: shown,
  });
  seed.template.timeZone = 'Pacific/Kiritimati';
  await expect(
    service.previewChange(identities.alex!.id, w.id, series.id, {
      expectedVersion: 1,
      from: '2090-01-02',
      input: recurrenceInput.parse(seed),
    }),
  ).rejects.toThrow('INVALID_INPUT');
});
it('returns explanatory empty change previews and reports stale sole-child replacement before rejecting empty apply', async () => {
  const w = await shared('Ett skyddat tillfälle'),
    p = '/api/workspaces/' + w.id;
  const input = task('2090-01-01', '2090-01-01'),
    { row: series } = await create('alex', p, input);
  const request = { expectedVersion: 1, from: '2090-01-01', input },
    expectedPreview = await changePreview('alex', p, series.id, request);
  const row = (await tasks(p))[0]!;
  await editTask(p, row, { title: 'Mitt val' });
  const stale = await post('alex', p + '/recurrence/' + series.id + '/change', {
    ...request,
    expectedPreview,
    requestId: randomUUID(),
  });
  expect(stale.statusCode, stale.body).toBe(409);
  expect(stale.json().code).toBe('PREVIEW_CHANGED');
  const empty = await changePreview('alex', p, series.id, request);
  expect(empty.occurrences).toEqual([]);
  expect(empty.preserved).toMatchObject([{ id: row.id, reason: 'edited' }]);
  expect(
    (
      await post('alex', p + '/recurrence/' + series.id + '/change', {
        ...request,
        expectedPreview: empty,
        requestId: randomUUID(),
      })
    ).statusCode,
  ).toBe(400);
  const made = await create('alex', p, event('2090-03-25T02:30', '2090-03-25'));
  const gap = await changePreview('alex', p, made.row.id, {
    expectedVersion: 1,
    from: '2090-03-26',
    input: event('2090-03-26T02:30', '2090-03-26'),
  });
  expect(gap.occurrences).toEqual([]);
  expect(gap.skipped).toEqual([
    { candidate: '2090-03-26', reason: 'nonexistent_time' },
  ]);
});
it('reserves manually recancelled and completed withdrawn occurrences', async () => {
  const w = await shared('Historiska undantag'),
    p = '/api/workspaces/' + w.id,
    { row: series } = await create('alex', p, task());
  await change('alex', p, series.id, {
    expectedVersion: 1,
    from: '2090-01-01',
    input: null,
  });
  const rows = await tasks(p),
    first = rows.find((t) => t.plannedDate === '2090-01-01')!,
    second = rows.find((t) => t.plannedDate === '2090-01-02')!;
  const restored = await editTask(p, first, { archived: false });
  await editTask(p, restored, { archived: true });
  await editTask(p, second, { status: 'completed' });
  const shown = await changePreview('alex', p, series.id, {
    expectedVersion: 2,
    from: '2090-01-01',
    input: task(),
  });
  expect(shown.preserved.map((r: { date: string }) => r.date)).toEqual([
    '2090-01-01',
    '2090-01-02',
  ]);
  expect(shown.occurrences.map((r: { date: string }) => r.date)).toEqual([
    '2090-01-03',
  ]);
});
it('guards JSON template associations for direct-role inserts and updates while retaining historical membership', async () => {
  const a = identities.alex!,
    w = await shared('Skyddad mall'),
    p = '/api/workspaces/' + w.id;
  const project = (
    await post('alex', root('alex') + '/projects', { title: 'Bara privat' })
  ).json();
  const { row: series } = await create('alex', p, task());
  const ownProject = (
    await post('alex', p + '/projects', { title: 'Gruppens projekt' })
  ).json();
  await withActor(runtime, a.id, (c) =>
    c.query(
      "UPDATE kompass.recurrence_series SET template=jsonb_set(template,'{projectId}',to_jsonb($2::text)) WHERE id=$1",
      [series.id, ownProject.id],
    ),
  );
  expect(
    (await get('alex', p + '/recurrence/' + series.id)).json().template
      .projectId,
  ).toBe(ownProject.id);
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        "UPDATE kompass.recurrence_series SET template=jsonb_set(template,'{assigneeId}',to_jsonb($2::text)) WHERE id=$1",
        [series.id, identities.outsider!.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '23514' });
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        "UPDATE kompass.recurrence_series SET template=jsonb_set(template,'{projectId}',to_jsonb($2::text)) WHERE id=$1",
        [series.id, project.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '23514' });
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        "INSERT INTO kompass.recurrence_series(workspace_id,kind,template,frequency,cadence_interval,start_date,until_date) VALUES($1,'task',$2,'daily',1,'2090-01-01','2090-01-03')",
        [w.id, JSON.stringify({ ...series.template, goalId: legacyGoal })],
      ),
    ),
  ).rejects.toMatchObject({ code: '23514' });
  const { row: appointment } = await create('alex', p, event());
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        "UPDATE kompass.recurrence_series SET template=jsonb_set(template,'{participantIds}',$2::jsonb) WHERE id=$1",
        [appointment.id, JSON.stringify([identities.outsider!.id])],
      ),
    ),
  ).rejects.toMatchObject({ code: '23514' });
  const token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, w.group, 'bea@example.test', token);
  await store.acceptInvitation(identities.bea!.id, token);
  const sharedEvent = event();
  sharedEvent.template.participantIds = [identities.bea!.id];
  const historical = await create('alex', p, sharedEvent);
  await store.removeMember(a.id, w.group, identities.bea!.id);
  expect(
    (await get('alex', p + '/recurrence/' + historical.row.id)).statusCode,
  ).toBe(200);
  expect(
    (
      await change('alex', p, historical.row.id, {
        expectedVersion: 1,
        from: '2090-01-01',
        input: null,
      })
    ).row.version,
  ).toBe(2);
});
it('rejects creation on a source date that resolves before workspace today but allows today', async () => {
  const w = await shared('Skapad på rätt dag');
  await post('alex', '/api/workspaces/' + w.id + '/planning-settings', {
    timeZone: 'UTC',
  });
  const service = createRecurrenceStore(
      runtime,
      () => new Date('2090-01-01T09:00:00Z'),
    ),
    seed = event('2090-01-01T00:30', '2090-01-02');
  seed.template.timeZone = 'Pacific/Kiritimati';
  await expect(
    service.preview(identities.alex!.id, w.id, recurrenceInput.parse(seed)),
  ).rejects.toThrow('INVALID_INPUT');
  seed.template.localStart = '2090-01-02T00:30';
  expect(
    (
      await service.preview(
        identities.alex!.id,
        w.id,
        recurrenceInput.parse(seed),
      )
    ).occurrences,
  ).toHaveLength(1);
});
