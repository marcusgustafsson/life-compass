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
const name = 'kompass_templates_' + randomUUID().replaceAll('-', '');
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
  await migrateThrough(10);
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
          "INSERT INTO kompass.tasks(workspace_id,title,description,priority,status,checklist) VALUES($1,'Befintlig uppgift','','normal','inbox',$2) RETURNING id",
          [
            identities.alex!.personalWorkspaceId,
            JSON.stringify([
              { id: randomUUID(), text: 'Behåll mig', done: true },
            ]),
          ],
        )
      ).rows[0].id,
  );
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

const edit = (row: Record<string, unknown>, changes: object = {}) => ({
  ...row,
  ...changes,
  expectedVersion: row.version,
});
it('appends independent checklist copies, preserves earlier tasks and rejects stale duplicate applications', async () => {
  const p = root('alex'),
    made = await post('alex', p + '/checklist-templates', {
      title: 'Utflykt',
      entries: ['Vatten', 'Matsäck'],
    });
  expect(made.statusCode).toBe(200);
  const template = made.json();
  const task = (await get('alex', p + '/tasks'))
      .json()
      .tasks.find((t: { id: string }) => t.id === legacyTask),
    existing = task.checklist[0];
  const apply = () =>
    post('alex', p + '/tasks/' + task.id + '/apply-template', {
      templateId: template.id,
      expectedVersion: task.version,
    });
  const raced = await Promise.all([apply(), apply()]);
  expect(raced.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const updated = raced.find((r) => r.statusCode === 200)!.json();
  expect(updated.checklist).toHaveLength(3);
  expect(updated.checklist[0]).toEqual(existing);
  expect(
    updated.checklist
      .slice(1)
      .map((e: { text: string; done: boolean }) => [e.text, e.done]),
  ).toEqual([
    ['Vatten', false],
    ['Matsäck', false],
  ]);
  expect(new Set(updated.checklist.map((e: { id: string }) => e.id)).size).toBe(
    3,
  );
  expect(
    (
      await post(
        'alex',
        p + '/checklist-templates/' + template.id + '/edit',
        edit(template, { entries: ['Nya skor'] }),
      )
    ).statusCode,
  ).toBe(200);
  expect(
    (await get('alex', p + '/tasks'))
      .json()
      .tasks.find((t: { id: string }) => t.id === task.id).checklist,
  ).toEqual(updated.checklist);
  const other = (
      await post('alex', p + '/tasks', { title: 'Ny utflykt' })
    ).json(),
    copy = await post('alex', p + '/tasks/' + other.id + '/apply-template', {
      templateId: template.id,
      expectedVersion: 1,
    });
  expect(copy.statusCode).toBe(200);
  expect(copy.json().checklist[0].text).toBe('Nya skor');
  expect(updated.checklist.map((e: { id: string }) => e.id)).not.toContain(
    copy.json().checklist[0].id,
  );
});
it('enforces combined entry limits, template versions, active templates and cross-workspace boundaries', async () => {
  const a = identities.alex!,
    group = await store.create(a.id, 'Annan yta'),
    w = (await store.detail(a.id, group))!.workspaceId,
    p = root('alex'),
    q = '/api/workspaces/' + w;
  const made = await post('alex', p + '/checklist-templates', {
    title: 'Två',
    entries: ['A', 'B'],
  });
  expect(made.statusCode).toBe(200);
  const template = made.json();
  const foreign = (
    await post('alex', q + '/tasks', { title: 'Annan uppgift' })
  ).json();
  expect(
    (
      await post('alex', q + '/tasks/' + foreign.id + '/apply-template', {
        templateId: template.id,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(400);
  expect((await get('bea', p + '/checklist-templates')).statusCode).toBe(404);
  const almost = (
    await post('alex', p + '/tasks', {
      title: 'Många',
      checklist: Array.from({ length: 29 }, (_, i) => ({
        id: randomUUID(),
        text: 'Punkt ' + i,
        done: false,
      })),
    })
  ).json();
  expect(
    (
      await post('alex', p + '/tasks/' + almost.id + '/apply-template', {
        templateId: template.id,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(400);
  const archived = await post(
    'alex',
    p + '/checklist-templates/' + template.id + '/edit',
    edit(template, { archived: true }),
  );
  expect(archived.statusCode).toBe(200);
  expect(
    (
      await post(
        'alex',
        p + '/checklist-templates/' + template.id + '/edit',
        edit(template),
      )
    ).statusCode,
  ).toBe(409);
  const empty = (await post('alex', p + '/tasks', { title: 'Tom' })).json();
  expect(
    (
      await post('alex', p + '/tasks/' + empty.id + '/apply-template', {
        templateId: template.id,
        expectedVersion: 1,
      })
    ).statusCode,
  ).toBe(400);
  for (const entries of [[], [' '], ['x'.repeat(201)], Array(31).fill('x')])
    expect(
      (
        await post('alex', p + '/checklist-templates', {
          title: 'Fel',
          entries,
        })
      ).statusCode,
    ).toBe(400);
  await expect(
    withActor(runtime, a.id, (c) =>
      c.query(
        'UPDATE kompass.checklist_templates SET workspace_id=$1 WHERE id=$2',
        [w, template.id],
      ),
    ),
  ).rejects.toThrow();
});
it('summarizes only authorized active tasks and uses explicit per-project denominators', async () => {
  const a = identities.alex!,
    group = await store.create(a.id, 'Överblick'),
    w = (await store.detail(a.id, group))!.workspaceId,
    p = '/api/workspaces/' + w;
  const project = (
    await post('alex', p + '/projects', { title: 'Helgen' })
  ).json();
  await post('alex', p + '/tasks', {
    title: 'Inkorg',
    projectId: project.id,
    dueDate: '2000-01-01',
  });
  await post('alex', p + '/tasks', {
    title: 'Klart',
    projectId: project.id,
    status: 'completed',
    dueDate: '2000-01-01',
  });
  await post('alex', p + '/tasks', {
    title: 'Paus',
    projectId: project.id,
    status: 'paused',
    dueDate: '2000-01-01',
  });
  await post('alex', p + '/tasks', {
    title: 'Framtid',
    status: 'planned',
    dueDate: '2200-01-01',
  });
  const archived = (
    await post('alex', p + '/tasks', {
      title: 'Arkiverad',
      projectId: project.id,
      dueDate: '2000-01-01',
    })
  ).json();
  await post(
    'alex',
    p + '/tasks/' + archived.id + '/edit',
    edit(archived, { archived: true }),
  );
  const summary = await get('alex', p + '/everyday-summary');
  expect(summary.statusCode).toBe(200);
  expect(summary.json()).toMatchObject({
    inbox: 1,
    open: 2,
    attention: 1,
    timeZone: 'Europe/Stockholm',
    projects: [
      { id: project.id, title: 'Helgen', completed: 1, eligible: 2, paused: 1 },
    ],
  });
  expect((await get('bea', p + '/everyday-summary')).statusCode).toBe(404);
  const checklist = p + '/tasks?view=checklist';
  const visible = await get('alex', checklist);
  expect(visible.statusCode).toBe(200);
  expect(visible.headers['cache-control']).toBe('no-store');
  expect(
    visible
      .json()
      .tasks.map((t: { title: string }) => t.title)
      .sort(),
  ).toEqual(['Framtid', 'Inkorg', 'Klart']);
  expect((await get('alex', p + '/tasks')).json().tasks).toHaveLength(5);
  expect((await get('bea', checklist)).statusCode).toBe(404);
  expect((await get('alex', p + '/tasks?view=unknown')).statusCode).toBe(400);
  const other = (await get('alex', root('alex') + '/everyday-summary')).json();
  expect(JSON.stringify(other)).not.toContain('Helgen');
});
