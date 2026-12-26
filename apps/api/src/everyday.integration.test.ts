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
const name = 'kompass_everyday_' + randomUUID().replaceAll('-', '');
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
  await migrateThrough(9);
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
  legacyGoal = (await post('alex', root('alex') + '/goals', goal())).json().id;
  await migrateThrough(32);
  await withActor(runtime, identities.alex!.id, async (c) => {
    await c.query(
      `INSERT INTO kompass.projects(workspace_id,title,description,outcome,status,version)
     VALUES($1,'Resan','Gammal text','Vila','planned',3)`,
      [identities.alex!.personalWorkspaceId],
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

const editTask = (task: Record<string, unknown>, changes: object = {}) => ({
  ...task,
  ...changes,
  expectedVersion: task.version,
});
it('captures independent inbox tasks, completes and reopens them with versions and preserves an upgrade', async () => {
  const p = root('alex'),
    r = await post('alex', p + '/tasks', { title: 'Boka en utflykt' });
  expect(r.statusCode).toBe(200);
  const task = r.json();
  expect(task).toMatchObject({
    title: 'Boka en utflykt',
    status: 'inbox',
    priority: 'normal',
    parentId: null,
    projectId: null,
    checklist: [],
    version: 1,
    completedAt: null,
  });
  const done = await post(
    'alex',
    p + '/tasks/' + task.id + '/edit',
    editTask(task, {
      status: 'completed',
      completedAt: '2000-01-01T00:00:00Z',
    }),
  );
  expect(done.statusCode).toBe(200);
  expect(Date.parse(done.json().completedAt)).toBeGreaterThan(
    Date.now() - 10000,
  );
  expect(
    (await post('alex', p + '/tasks/' + task.id + '/edit', editTask(task)))
      .statusCode,
  ).toBe(409);
  const reopen = await post(
    'alex',
    p + '/tasks/' + task.id + '/edit',
    editTask(done.json(), { status: 'planned' }),
  );
  expect(reopen.statusCode).toBe(200);
  expect(reopen.json().completedAt).toBeNull();
  const list = await get('alex', p + '/tasks');
  expect(list.statusCode).toBe(200);
  expect(list.json().tasks.some((t: { id: string }) => t.id === task.id)).toBe(
    true,
  );
  expect(
    (await get('alex', p + '/goals'))
      .json()
      .goals.some((g: { id: string }) => g.id === legacyGoal),
  ).toBe(true);
  expect((await get('bea', p + '/tasks')).statusCode).toBe(404);
  expect(
    (await post('bea', p + '/tasks', { title: 'Otillåtet' })).statusCode,
  ).toBe(404);
});
it('links same-workspace projects/tasks, retains archived links and rejects foreign or new archived links', async () => {
  const p = root('alex'),
    foreign = (await post('bea', root('bea') + '/goals', goal())).json();
  const made = await post('alex', p + '/projects', {
    title: 'Gemensam utflykt',
    goalId: legacyGoal,
    startDate: '2027-01-01',
    targetDate: '2027-06-01',
  });
  expect(made.statusCode).toBe(200);
  const project = made.json();
  await post('alex', p + '/plans/2027', plan('År'));
  const milestone = (
    await post('alex', p + '/plans/2027/milestones', {
      title: 'Etapp',
      description: '',
      successDefinition: '',
      targetDate: '2027-03-01',
      areaId: null,
      goalId: legacyGoal,
      assigneeId: null,
      status: 'planned',
    })
  ).json();
  const task = (
    await post('alex', p + '/tasks', {
      title: 'Packa',
      projectId: project.id,
      goalId: legacyGoal,
      milestoneId: milestone.id,
    })
  ).json();
  expect(task.projectId).toBe(project.id);
  expect(task.milestoneId).toBe(milestone.id);
  expect(
    (
      await post('bea', root('bea') + '/tasks', {
        title: 'Främmande etapp',
        milestoneId: milestone.id,
      })
    ).statusCode,
  ).toBe(400);
  expect(
    (await post('alex', p + '/projects', { title: 'Fel', goalId: foreign.id }))
      .statusCode,
  ).toBe(400);
  expect(
    (await post('alex', p + '/tasks', { title: 'Fel', goalId: foreign.id }))
      .statusCode,
  ).toBe(400);
  expect(
    (
      await post('bea', root('bea') + '/tasks', {
        title: 'Fel',
        projectId: project.id,
      })
    ).statusCode,
  ).toBe(400);
  const archived = await post(
    'alex',
    p + '/projects/' + project.id + '/edit',
    editTask(project, { archived: true }),
  );
  expect(archived.statusCode).toBe(200);
  expect(
    (await post('alex', p + '/tasks', { title: 'Ny', projectId: project.id }))
      .statusCode,
  ).toBe(400);
  expect(
    (
      await post(
        'alex',
        p + '/tasks/' + task.id + '/edit',
        editTask(task, { description: 'Behåll kopplingen' }),
      )
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await post(
        'alex',
        p + '/projects/' + project.id + '/edit',
        editTask(project),
      )
    ).statusCode,
  ).toBe(409);
  expect((await get('bea', p + '/projects')).statusCode).toBe(404);
});
it('enforces one subtask level, no cycles and no implicit child completion', async () => {
  const p = root('alex'),
    a = (await post('alex', p + '/tasks', { title: 'Förälder' })).json();
  expect(a.id).toBeTruthy();
  const b = (
    await post('alex', p + '/tasks', { title: 'Barn', parentId: a.id })
  ).json();
  expect(b.parentId).toBe(a.id);
  expect(
    (await post('alex', p + '/tasks', { title: 'Barnbarn', parentId: b.id }))
      .statusCode,
  ).toBe(400);
  expect(
    (
      await post(
        'alex',
        p + '/tasks/' + a.id + '/edit',
        editTask(a, { parentId: b.id }),
      )
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await post(
        'alex',
        p + '/tasks/' + a.id + '/edit',
        editTask(a, { parentId: a.id }),
      )
    ).statusCode,
  ).toBe(400);
  const c = (await post('alex', p + '/tasks', { title: 'Annan rot' })).json();
  expect(
    (
      await post(
        'alex',
        p + '/tasks/' + a.id + '/edit',
        editTask(a, { parentId: c.id }),
      )
    ).statusCode,
  ).toBe(400);
  expect(
    (
      await post(
        'alex',
        p + '/tasks/' + a.id + '/edit',
        editTask(a, { status: 'completed' }),
      )
    ).statusCode,
  ).toBe(200);
  expect(
    (await get('alex', p + '/tasks'))
      .json()
      .tasks.find((t: { id: string }) => t.id === b.id).status,
  ).toBe('inbox');
  const d = (await post('alex', p + '/tasks', { title: 'Rot D' })).json(),
    e = (await post('alex', p + '/tasks', { title: 'Rot E' })).json();
  const raced = await Promise.all([
    post(
      'alex',
      p + '/tasks/' + d.id + '/edit',
      editTask(d, { parentId: e.id }),
    ),
    post(
      'alex',
      p + '/tasks/' + e.id + '/edit',
      editTask(e, { parentId: d.id }),
    ),
  ]);
  expect(raced.map((r) => r.statusCode).sort()).toEqual([200, 400]);
});
it('validates checklist identity, bounded dates, current-member assignments and records departed names', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    group = await store.create(a.id, 'Vänner'),
    detail = await store.detail(a.id, group),
    p = '/api/workspaces/' + detail!.workspaceId;
  const token = 'a'.repeat(64);
  await store.createInvitation(a.id, group, 'bea@example.test', token);
  await store.acceptInvitation(b.id, token);
  const entries = [{ id: randomUUID(), text: 'Vatten', done: false }];
  const made = await post('alex', p + '/tasks', {
    title: 'Packa',
    assigneeId: b.id,
    checklist: entries,
  });
  expect(made.statusCode).toBe(200);
  const task = made.json();
  expect(task.assigneeName).toBe('bea');
  const project = (
    await post('alex', p + '/projects', { title: 'Helgen', assigneeId: b.id })
  ).json();
  await store.removeMember(a.id, group, b.id);
  expect(
    (
      await post(
        'alex',
        p + '/tasks/' + task.id + '/edit',
        editTask(task, { checklist: [{ ...entries[0], done: true }] }),
      )
    ).statusCode,
  ).toBe(200);
  expect(
    (
      await post(
        'alex',
        p + '/projects/' + project.id + '/edit',
        editTask(project, { description: 'Fortsättning' }),
      )
    ).statusCode,
  ).toBe(200);
  expect(
    (await post('alex', p + '/tasks', { title: 'Ny', assigneeId: b.id }))
      .statusCode,
  ).toBe(400);
  expect(
    (await post('alex', p + '/projects', { title: 'Nytt', assigneeId: b.id }))
      .statusCode,
  ).toBe(400);
  expect((await get('bea', p + '/tasks')).statusCode).toBe(404);
  for (const body of [
    { checklist: [entries[0], entries[0]] },
    {
      checklist: Array.from({ length: 31 }, () => ({
        id: randomUUID(),
        text: 'x',
        done: false,
      })),
    },
    { dueDate: '2027-02-29' },
    { priority: 'urgent' },
    { checklist: [{ ...entries[0], done: 'false' }] },
  ])
    expect(
      (await post('alex', p + '/tasks', { title: 'Ogiltig', ...body }))
        .statusCode,
    ).toBe(400);
  expect(
    (
      await post('alex', p + '/projects', {
        title: 'Datum',
        startDate: '2027-02-01',
        targetDate: '2027-01-01',
      })
    ).statusCode,
  ).toBe(400);
});
it('uses a persisted authorized workspace time zone and returns coherent goal/project/task choices', async () => {
  const p = root('alex'),
    defaults = await get('alex', p + '/planning-settings');
  expect(defaults.statusCode).toBe(200);
  expect(defaults.json().timeZone).toBe('Europe/Stockholm');
  expect(
    (
      await post('alex', p + '/planning-settings', {
        timeZone: 'Pacific/Kiritimati',
      })
    ).statusCode,
  ).toBe(200);
  expect(
    (await post('alex', p + '/planning-settings', { timeZone: 'Not/AZone' }))
      .statusCode,
  ).toBe(400);
  expect(
    (await post('bea', p + '/planning-settings', { timeZone: 'UTC' }))
      .statusCode,
  ).toBe(404);
  const view = await get('alex', p + '/everyday/view');
  expect(view.statusCode).toBe(200);
  expect(view.json().timeZone).toBe('Pacific/Kiritimati');
  expect(view.json().asOf).toBe(
    new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Pacific/Kiritimati',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date()),
  );
  expect(
    view.json().goals.some((g: { id: string }) => g.id === legacyGoal),
  ).toBe(true);
  expect(view.json().assignees.map((x: { id: string }) => x.id)).toEqual([
    identities.alex!.id,
  ]);
  expect((await get('bea', p + '/everyday/view')).statusCode).toBe(404);
});
it('rejects direct runtime workspace moves and cross-workspace references with RLS and composite foreign keys', async () => {
  const a = identities.alex!,
    b = identities.bea!,
    p = root('alex'),
    made = await post('alex', p + '/tasks', { title: 'Privat' });
  expect(made.statusCode).toBe(200);
  const task = made.json(),
    foreign = (
      await post('bea', root('bea') + '/projects', { title: 'Annan yta' })
    ).json();
  expect(
    await withActor(
      runtime,
      b.id,
      async (c) =>
        (await c.query('SELECT id FROM kompass.tasks WHERE id=$1', [task.id]))
          .rows,
    ),
  ).toEqual([]);
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query('UPDATE kompass.tasks SET workspace_id=$1 WHERE id=$2', [
        b.personalWorkspaceId,
        task.id,
      ]),
    ),
  ).rejects.toThrow();
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query('UPDATE kompass.tasks SET project_id=$1 WHERE id=$2', [
        foreign.id,
        task.id,
      ]),
    ),
  ).rejects.toThrow();
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query("UPDATE kompass.workspaces SET kind='group' WHERE id=$1", [
        a.personalWorkspaceId,
      ]),
    ),
  ).rejects.toThrow();
});

it('upgrades project context without loss and keeps older clients, concurrent edits and outsiders from erasing it', async () => {
  const p = root('alex') + '/projects';
  const old = (await get('alex', p))
    .json()
    .projects.find((t: { title: string }) => t.title === 'Resan');
  expect(old).toMatchObject({
    description: 'Gammal text',
    outcome: 'Vila',
    version: 3,
    purpose: '',
    notes: '',
    decisions: '',
    nextStep: '',
  });
  const context = {
    purpose: 'Vila ihop',
    notes: 'Tågtider',
    decisions: 'Vi tar tåget',
    nextStep: 'Jämför avgångar',
  };
  const made = await post('alex', p, { title: 'Fjällen', ...context });
  expect(made.json()).toMatchObject(context);
  const path = p + '/' + old.id + '/edit';
  const change = { ...old, ...context, expectedVersion: 3 };
  expect((await post('bea', path, change)).statusCode).toBe(404);
  expect((await post('alex', path, change)).json()).toMatchObject({
    ...context,
    version: 4,
  });
  expect(
    (await post('alex', path, { ...change, notes: 'Stale' })).statusCode,
  ).toBe(409);
  const legacy = { ...old, expectedVersion: 4, archived: true };
  for (const key of Object.keys(context)) delete legacy[key];
  expect((await post('alex', path, legacy)).json()).toMatchObject({
    ...context,
    archived: true,
    version: 5,
  });
  expect(
    (await post('alex', p, { title: 'Fel', decisions: 'x'.repeat(4001) }))
      .statusCode,
  ).toBe(400);
  expect((await get('outsider', p)).statusCode).toBe(404);
});
