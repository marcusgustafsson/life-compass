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
const name = 'kompass_calendar_' + randomUUID().replaceAll('-', '');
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
let legacyTask: string;
let legacyGoal: string;
let beforeUpgrade: { tasks: unknown; templates: unknown; history: unknown };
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
  await migrateThrough(11);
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
  legacyTask = await withActor(
    runtime,
    identities.alex!.id,
    async (c) =>
      (
        await c.query(
          "INSERT INTO kompass.tasks(workspace_id,title,description,priority,status,planned_date,checklist) VALUES($1,'Befintlig uppgift','','normal','inbox','2027-01-04',$2) RETURNING id",
          [
            identities.alex!.personalWorkspaceId,
            JSON.stringify([
              { id: randomUUID(), text: 'Behåll mig', done: true },
            ]),
          ],
        )
      ).rows[0].id,
  );
  legacyGoal = (
    await post('alex', root('alex') + '/goals', {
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
    })
  ).json().id;
  await post('alex', root('alex') + '/checklist-templates', {
    title: 'Äldre mall',
    entries: ['Behåll punkten'],
  });
  beforeUpgrade = {
    tasks: await legacyTaskRows(),
    templates: (
      await get('alex', root('alex') + '/checklist-templates')
    ).json(),
    history: (
      await get('alex', root('alex') + '/goals/' + legacyGoal + '/history')
    ).json(),
  };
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

const common = () => ({
  title: 'Middag',
  description: 'Tid tillsammans',
  location: 'Hemma',
  category: 'activity',
  participantIds: [] as string[],
});
const timed = (localStart = '2027-01-08T18:00') => ({
  ...common(),
  kind: 'timed',
  localStart,
  timeZone: 'Europe/Stockholm',
  durationMinutes: 90,
  disambiguation: 'reject',
});
const allDay = (startDate = '2027-01-08', endDate = '2027-01-09') => ({
  ...common(),
  kind: 'all_day',
  startDate,
  endDate,
});
const view = (p: string, from = '2027-01-01', to = '2027-02-01') =>
  p + '/calendar/view?from=' + from + '&to=' + to;
const editEvent = (row: Record<string, unknown>, changes: object = {}) => ({
  ...row,
  participantIds: (row.participants as { id: string }[]).map((x) => x.id),
  expectedVersion: row.version,
  ...changes,
});
async function workspace(label: string) {
  const group = await store.create(identities.alex!.id, label);
  return {
    group,
    id: (await store.detail(identities.alex!.id, group))!.workspaceId,
  };
}
it('upgrades existing planning data and returns a usable calendar without an annual plan', async () => {
  const p = root('alex'),
    response = await get('alex', view(p));
  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({
    events: [],
    milestones: [],
    timeZone: 'Europe/Stockholm',
    from: '2027-01-01',
    to: '2027-02-01',
  });
  expect(response.json().tasks.map((t: { id: string }) => t.id)).toEqual([
    legacyTask,
  ]);
  expect(await legacyTaskRows()).toEqual(beforeUpgrade.tasks);
  expect((await get('alex', p + '/checklist-templates')).json()).toEqual(
    beforeUpgrade.templates,
  );
  expect(
    (await get('alex', p + '/goals/' + legacyGoal + '/history')).json(),
  ).toEqual(beforeUpgrade.history);
});
it('creates, edits, archives and restores events with atomic optimistic versions and preserved instants', async () => {
  const p = root('bea'),
    r = p + '/calendar/events';
  const made = await post('bea', r, {
    ...timed(),
    participantIds: [identities.bea!.id.toUpperCase()],
  });
  expect(made.statusCode).toBe(200);
  const event = made.json();
  expect(event).toMatchObject({
    startAt: '2027-01-08T17:00:00.000Z',
    endAt: '2027-01-08T18:30:00.000Z',
    version: 1,
    participants: [{ id: identities.bea!.id, name: 'bea' }],
  });
  const raced = await Promise.all(
    ['A', 'B'].map((title) =>
      post('bea', r + '/' + event.id + '/edit', editEvent(event, { title })),
    ),
  );
  expect(raced.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const changed = raced.find((r) => r.statusCode === 200)!.json();
  expect(changed.startAt).toBe(event.startAt);
  const archived = await post(
    'bea',
    r + '/' + event.id + '/edit',
    editEvent(changed, { archived: true }),
  );
  expect(archived.statusCode).toBe(200);
  expect((await get('bea', view(p))).json().events[0]).toMatchObject({
    id: event.id,
    archived: true,
  });
  const restored = await post(
    'bea',
    r + '/' + event.id + '/edit',
    editEvent(archived.json(), { ...allDay(), archived: false }),
  );
  expect(restored.statusCode).toBe(200);
  expect(restored.json()).toMatchObject({
    kind: 'all_day',
    startDate: '2027-01-08',
    endDate: '2027-01-09',
    version: 4,
  });
  expect(restored.json()).not.toHaveProperty('startAt');
  const back = await post(
    'bea',
    r + '/' + event.id + '/edit',
    editEvent(restored.json(), { ...timed(), durationMinutes: 30 }),
  );
  expect(back.statusCode).toBe(200);
  expect(back.json().endAt).toBe('2027-01-08T17:30:00.000Z');
});
it('rejects gap/ambiguous times and invalid JSON without partially writing events or participants', async () => {
  const w = await workspace('Tidsval'),
    p = '/api/workspaces/' + w.id,
    r = p + '/calendar/events';
  for (const disambiguation of ['reject', 'earlier', 'later']) {
    const response = await post('alex', r, {
      ...timed('2027-03-28T02:30'),
      disambiguation,
      participantIds: [identities.alex!.id],
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('INVALID_LOCAL_TIME');
  }
  const ambiguous = await post('alex', r, timed('2027-10-31T02:30'));
  expect(ambiguous.statusCode).toBe(400);
  expect(ambiguous.json().code).toBe('AMBIGUOUS_LOCAL_TIME');
  expect(
    (await post('alex', r, { ...timed(), durationMinutes: '60' })).statusCode,
  ).toBe(400);
  expect(
    (await get('alex', view(p, '2027-03-01', '2027-04-01'))).json().events,
  ).toEqual([]);
  for (const [disambiguation, startAt] of [
    ['earlier', '2027-10-31T00:30:00.000Z'],
    ['later', '2027-10-31T01:30:00.000Z'],
  ]) {
    const made = await post('alex', r, {
      ...timed('2027-10-31T02:30'),
      disambiguation,
    });
    expect(made.statusCode).toBe(200);
    expect(made.json().startAt).toBe(startAt);
  }
  await withActor(runtime, identities.alex!.id, async (c) => {
    expect(
      (
        await c.query(
          'SELECT count(*)::int AS n FROM kompass.calendar_event_participants WHERE workspace_id=$1',
          [w.id],
        )
      ).rows[0].n,
    ).toBe(0);
  });
});
it('shares only group events, retains departed participant names and denies new foreign assignments', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    w = await workspace('Deltagare'),
    p = '/api/workspaces/' + w.id,
    r = p + '/calendar/events',
    token = randomUUID().replaceAll('-', '').repeat(2);
  await store.createInvitation(a.id, w.group, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const made = await post('alex', r, { ...allDay(), participantIds: [b.id] });
  expect(made.statusCode).toBe(200);
  const event = made.json();
  expect((await get('bea', view(p))).json().events[0].participants).toEqual([
    { id: b.id, name: 'bea' },
  ]);
  expect((await get('outsider', view(p))).statusCode).toBe(404);
  expect((await get('bea', view(root('alex')))).statusCode).toBe(404);
  expect(
    (
      await post('alex', r, {
        ...allDay(),
        participantIds: [identities.outsider!.id],
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await post(
        'bea',
        root('bea') + '/calendar/events/' + event.id + '/edit',
        editEvent(event),
      )
    ).statusCode,
  ).toBe(404);
  await store.removeMember(a.id, w.group, b.id);
  expect((await get('bea', view(p))).statusCode).toBe(404);
  expect(
    (await post('bea', r + '/' + event.id + '/edit', editEvent(event)))
      .statusCode,
  ).toBe(404);
  const retained = await post(
    'alex',
    r + '/' + event.id + '/edit',
    editEvent(event, { description: 'Behåll historisk deltagare' }),
  );
  expect(retained.statusCode).toBe(200);
  expect(retained.json().participants).toEqual(event.participants);
  expect(
    (await post('alex', r, { ...allDay(), participantIds: [b.id] })).statusCode,
  ).toBe(400);
  const cleared = await post(
    'alex',
    r + '/' + event.id + '/edit',
    editEvent(retained.json(), { participantIds: [] }),
  );
  expect(cleared.statusCode).toBe(200);
  expect(cleared.json().participants).toEqual([]);
});
it('enforces forced RLS, same-workspace event references and immutable placement at the SQL boundary', async () => {
  const a = identities.alex!,
    w = await workspace('SQL-gräns'),
    p = '/api/workspaces/' + w.id;
  const made = await post('alex', p + '/calendar/events', allDay());
  expect(made.statusCode).toBe(200);
  const event = made.json();
  await withActor(runtime, identities.outsider!.id, async (c) => {
    expect(
      (
        await c.query('SELECT * FROM kompass.calendar_events WHERE id=$1', [
          event.id,
        ])
      ).rowCount,
    ).toBe(0);
    expect(
      (
        await c.query(
          'SELECT * FROM kompass.calendar_event_participants WHERE event_id=$1',
          [event.id],
        )
      ).rowCount,
    ).toBe(0);
  });
  const rawParticipant = (workspaceId: string, userId: string) =>
    withActor(runtime, a.id, (c) =>
      c.query(
        'INSERT INTO kompass.calendar_event_participants(workspace_id,event_id,user_id,recorded_name) VALUES($1,$2,$3,$4)',
        [workspaceId, event.id, userId, 'Namn'],
      ),
    );
  await expect(rawParticipant(a.personalWorkspaceId, a.id)).rejects.toThrow(
    /foreign key/,
  );
  await expect(rawParticipant(w.id, identities.outsider!.id)).rejects.toThrow(
    /row-level security/,
  );
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        'UPDATE kompass.calendar_events SET workspace_id=$1 WHERE id=$2',
        [a.personalWorkspaceId, event.id],
      ),
    ),
  ).rejects.toThrow(/permission denied/);
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query('DELETE FROM kompass.calendar_events WHERE id=$1', [event.id]),
    ),
  ).rejects.toThrow(/permission denied/);
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        'UPDATE kompass.calendar_events SET end_date=start_date WHERE id=$1',
        [event.id],
      ),
    ),
  ).rejects.toThrow(/check constraint/);
  await expect(
    withActor(runtime, identities.outsider!.id, (c) =>
      c.query(
        "INSERT INTO kompass.calendar_events(workspace_id,title,description,location,category,kind,start_date,end_date) VALUES($1,'X','','','other','all_day','2027-01-01','2027-01-02')",
        [w.id],
      ),
    ),
  ).rejects.toThrow(/row-level security/);
});
it('projects interval overlaps in the workspace zone while keeping all-day dates independent of instants', async () => {
  const w = await workspace('Överlapp'),
    p = '/api/workspaces/' + w.id,
    r = p + '/calendar/events';
  const crossing = await post('alex', r, {
    ...timed('2027-01-01T22:30'),
    timeZone: 'UTC',
    durationMinutes: 120,
  });
  expect(crossing.statusCode).toBe(200);
  const excluded = await post('alex', r, {
    ...timed('2027-01-02T00:00'),
    timeZone: 'Europe/Stockholm',
    durationMinutes: 30,
  });
  expect(excluded.statusCode).toBe(200);
  const civil = await post('alex', r, allDay('2027-01-01', '2027-01-03'));
  expect(civil.statusCode).toBe(200);
  const first = (await get('alex', view(p, '2027-01-01', '2027-01-02'))).json();
  expect(first.events.map((e: { id: string }) => e.id).sort()).toEqual(
    [crossing.json().id, civil.json().id].sort(),
  );
  const second = (
    await get('alex', view(p, '2027-01-02', '2027-01-03'))
  ).json();
  expect(second.events).toHaveLength(3);
  await post('alex', p + '/planning-settings', {
    timeZone: 'America/Los_Angeles',
  });
  expect(
    (await get('alex', view(p, '2027-01-02', '2027-01-03')))
      .json()
      .events.map((e: { id: string }) => e.id),
  ).toEqual([civil.json().id]);
  await post('alex', p + '/planning-settings', { timeZone: 'Pacific/Apia' });
  await post('alex', r, {
    ...timed('2011-12-30T09:00'),
    timeZone: 'UTC',
    durationMinutes: 120,
  });
  const skipped = await get('alex', view(p, '2011-12-30', '2011-12-31'));
  expect(skipped.statusCode).toBe(200);
  expect(skipped.json().events).toEqual([]);
});
it('projects only nonarchived planned tasks and target-date milestones with their real statuses', async () => {
  const w = await workspace('Planerade steg'),
    p = '/api/workspaces/' + w.id;
  const task = (
    await post('alex', p + '/tasks', {
      title: 'Vila',
      plannedDate: '2027-01-05',
      status: 'paused',
    })
  ).json();
  await post('alex', p + '/tasks', {
    title: 'Bara deadline',
    dueDate: '2027-01-05',
  });
  const archived = (
    await post('alex', p + '/tasks', {
      title: 'Arkiverad',
      plannedDate: '2027-01-05',
    })
  ).json();
  await post('alex', p + '/tasks/' + archived.id + '/edit', {
    ...archived,
    archived: true,
    expectedVersion: 1,
  });
  await post('alex', p + '/plans/2027', {
    timeZone: 'Europe/Stockholm',
    vision: '',
    theme: 'År',
    priorities: '',
    more: '',
    less: '',
    quarters: [1, 2, 3, 4].map((quarter) => ({
      quarter,
      theme: '',
      priorities: '',
    })),
  });
  const milestone = (
    await post('alex', p + '/plans/2027/milestones', {
      title: 'Etapp',
      description: '',
      successDefinition: '',
      targetDate: '2027-01-06',
      areaId: null,
      goalId: null,
      assigneeId: null,
      status: 'completed',
    })
  ).json();
  const response = await get('alex', view(p));
  expect(response.statusCode).toBe(200);
  expect(response.json().tasks).toEqual([task]);
  expect(response.json().milestones).toEqual([milestone]);
  expect(
    (await get('alex', view(p, '2027-02-01', '2027-03-01'))).json(),
  ).toMatchObject({ tasks: [], milestones: [] });
});
it('rejects invalid or overfull ranges explicitly instead of silently truncating a combined projection', async () => {
  const w = await workspace('Gräns'),
    p = '/api/workspaces/' + w.id;
  for (const title of ['Ett', 'Två'])
    await post('alex', p + '/tasks', { title, plannedDate: '2027-01-04' });
  await withActor(runtime, identities.alex!.id, (c) =>
    c.query(
      "INSERT INTO kompass.calendar_events(workspace_id,title,description,location,category,kind,start_date,end_date) SELECT $1,'Händelse '||n,'','','other','all_day','2027-01-04','2027-01-05' FROM generate_series(1,998) n",
      [w.id],
    ),
  );
  const full = await get('alex', view(p));
  expect(full.statusCode).toBe(200);
  expect(full.json().events.length + full.json().tasks.length).toBe(1000);
  const date = '2027-01-04';
  const menu = p + '/food/weeks/' + date;
  const planned = await post('alex', menu, {
    action: 'text',
    title: 'Soppa',
    servings: 2,
    expected: null,
    date,
  });
  expect(planned.statusCode).toBe(200);
  const withDinner = await get('alex', view(p));
  expect(withDinner.statusCode).toBe(400);
  expect(withDinner.json().code).toBe('RANGE_TOO_LARGE');
  expect(
    (
      await post('alex', menu, {
        action: 'remove',
        expected: planned.json().meals[0].revision,
        date,
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await post(
        'alex',
        p + '/calendar/events',
        allDay('2027-01-04', '2027-01-05'),
      )
    ).statusCode,
  ).toBe(200);
  const capped = await get('alex', view(p));
  expect(capped.statusCode).toBe(400);
  expect(capped.json().code).toBe('RANGE_TOO_LARGE');
  expect(
    (await get('alex', view(p, '2027-01-05', '2027-01-06'))).statusCode,
  ).toBe(200);
  expect(
    (await get('alex', view(p, '2027-01-01', '2027-03-01'))).statusCode,
  ).toBe(400);
});
it('supplies a server-date context and reloads an authorized event even after it moves outside the viewed range', async () => {
  const w = await workspace('Navigering'),
    p = '/api/workspaces/' + w.id;
  const context = await get('alex', p + '/calendar/context');
  expect(context.statusCode).toBe(200);
  expect(context.json().timeZone).toBe('Europe/Stockholm');
  expect(context.json().asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  const made = await post('alex', p + '/calendar/events', allDay());
  expect(made.statusCode).toBe(200);
  const path = p + '/calendar/events/' + made.json().id;
  const moved = await post(
    'alex',
    path + '/edit',
    editEvent(made.json(), { ...allDay('2027-03-01', '2027-03-02') }),
  );
  expect(moved.statusCode).toBe(200);
  expect((await get('alex', view(p))).json().events).toEqual([]);
  expect((await get('alex', path)).json()).toEqual(moved.json());
  expect((await get('outsider', path)).statusCode).toBe(404);
  expect((await get('outsider', p + '/calendar/context')).statusCode).toBe(404);
});
it('selects only the actual civil date across a disjoint midnight rollback', async () => {
  const { id } = await workspace('Historisk midnatt'),
    p = '/api/workspaces/' + id;
  expect(
    (
      await post('alex', p + '/planning-settings', {
        timeZone: 'America/St_Johns',
      })
    ).statusCode,
  ).toBe(200);
  const saved = await post('alex', p + '/calendar/events', {
    ...timed('2009-11-01T02:45'),
    timeZone: 'UTC',
    durationMinutes: 10,
  });
  expect(saved.statusCode).toBe(200);
  const october = (
    await get('alex', view(p, '2009-10-31', '2009-11-01'))
  ).json();
  const november = (
    await get('alex', view(p, '2009-11-01', '2009-11-02'))
  ).json();
  expect(october.events.map((e: { id: string }) => e.id)).toContain(
    saved.json().id,
  );
  expect(november.events).toHaveLength(0);
});

async function legacyTaskRows() {
  return withActor(runtime, identities.alex!.id, async (c) =>
    (
      await c.query(
        'SELECT row_to_json(t) AS row FROM kompass.tasks t WHERE id=$1',
        [legacyTask],
      )
    ).rows.map((r) => r.row),
  );
}
