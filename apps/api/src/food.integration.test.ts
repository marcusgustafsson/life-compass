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
const name = 'kompass_food_' + randomUUID().replaceAll('-', '');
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
const root = (w: string) => '/api/workspaces/' + w;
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
  await migrateThrough(migrationUrl, 18);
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
  for (const who of ['alex', 'bea', 'outsider', 'diner']) {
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
  await command('alex', root(w) + '/tasks', { title: 'Befintlig uppgift' });
  await migrateThrough(migrationUrl, 19);
  const old = recipe('Före veckomenyn');
  const path = recipes(people.outsider!.personalWorkspaceId);
  await command('outsider', path, old);
  const favorite = await command(
    'outsider',
    path + '/' + old.id + '/favorite',
    { favorite: true },
  );
  await migrateThrough(migrationUrl, 20);
  const oldWorkspace = people.outsider!.personalWorkspaceId;
  await withActor(runtime, people.outsider!.id, async (c) => {
    await c.query(
      'INSERT INTO kompass.meal_recipe_versions(workspace_id,recipe_id,version) VALUES($1,$2,1)',
      [oldWorkspace, old.id],
    );
    await c.query(
      "INSERT INTO kompass.planned_meals(workspace_id,day,kind,servings,recipe_id,recipe_version) VALUES($1,'2026-12-28','recipe',2,$2,1)",
      [oldWorkspace, old.id],
    );
  });
  await migrateThrough(migrationUrl, 21);
  const addition = randomUUID();
  await withActor(runtime, people.outsider!.id, (c) =>
    c.query(
      "INSERT INTO kompass.shopping_additions(workspace_id,week_start,id,name,category) VALUES($1,'2027-01-04',$2,'Diskmedel','Hushåll')",
      [oldWorkspace, addition],
    ),
  );
  await migrateDatabase(migrationUrl);
  await migrateDatabase(migrationUrl);
  expect(await basket(oldWorkspace, 'outsider', '2027-01-04')).toMatchObject({
    task: null,
    additions: [{ id: addition, title: 'Diskmedel' }],
  });
  expect((await basket(oldWorkspace, 'outsider')).items).toMatchObject([
    { name: 'Tomater', amount: '0,25', status: 'open' },
  ]);
  expect(await command('outsider', path, old)).toEqual(favorite);
  expect((await get('outsider', path)).json().items).toEqual([favorite]);
});
afterAll(async () => {
  await app?.close();
  await runtime?.end();
  await owner?.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.end();
});

const recipes = (w: string) => root(w) + '/food/recipes';
const recipe = (title = 'Tomatpasta') => ({
  id: randomUUID(),
  title,
  description: '',
  source: '',
  prep: 10,
  cook: 20,
  servings: 4,
  categories: ['Vardag'],
  tags: ['Pasta'],
  ingredients: [
    {
      name: 'Tomater',
      quantity: '0.5',
      unit: 'kg',
      category: 'Grönsaker',
      preparation: 'Hacka',
      note: '',
      optional: false,
    },
  ],
  steps: ['Koka'],
});
it('upgrades twice with existing tasks intact, enforces RLS, ownership and composite keys', async () => {
  expect(
    (
      await owner.query(
        "select title from kompass.tasks where title='Befintlig uppgift'",
      )
    ).rowCount,
  ).toBe(1);
  const w = people.alex!.personalWorkspaceId;
  const input = recipe();
  await command('alex', recipes(w), input);
  const b = people.bea!;
  expect(
    await withActor(
      runtime,
      b.id,
      async (c) => (await c.query('select * from kompass.recipes')).rows,
    ),
  ).toEqual([]);
  await expect(
    withActor(runtime, b.id, (c) =>
      c.query(
        'insert into kompass.recipe_favorites(workspace_id,recipe_id) values ($1,$2)',
        [w, input.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  await expect(
    withActor(runtime, b.id, (c) =>
      c.query(
        'insert into kompass.recipe_favorites(workspace_id,recipe_id) values ($1,$2)',
        [b.personalWorkspaceId, input.id],
      ),
    ),
  ).rejects.toMatchObject({ code: '23503' });
  await expect(
    withActor(runtime, people.alex!.id, (c) =>
      c.query('update kompass.recipes set workspace_id=$1', [
        b.personalWorkspaceId,
      ]),
    ),
  ).rejects.toMatchObject({ code: '42501' });
  expect(
    (
      await owner.query(
        "select relname from pg_class where relname in ('recipes','recipe_favorites') and relrowsecurity and relforcerowsecurity",
      )
    ).rowCount,
  ).toBe(2);
});
it('keeps recipe reads, references and writes scoped even between members and after removal', async () => {
  const { w, group } = await shared('Köket', true);
  const personal = recipes(people.alex!.personalWorkspaceId);
  const r = recipe('Privat soppa');
  await command('alex', personal, r);
  const path = recipes(w);
  expect((await get('bea', personal)).statusCode).toBe(404);
  expect((await post('bea', personal, recipe())).statusCode).toBe(404);
  expect(
    (await post('bea', path + '/' + r.id + '/favorite', { favorite: true }))
      .statusCode,
  ).toBe(404);
  expect(
    (
      await post('bea', path + '/' + r.id + '/edit', {
        ...r,
        expectedVersion: 1,
        archived: false,
      })
    ).statusCode,
  ).toBe(404);
  expect((await get('bea', path)).body).not.toContain('Privat soppa');
  expect((await get('outsider', path)).statusCode).toBe(404);
  const saved = await command('alex', path, recipe());
  await command('bea', path + '/' + saved.id + '/favorite', { favorite: true });
  expect((await get('bea', path)).json().items[0].favorite).toBe(true);
  expect((await get('alex', path)).json().items[0].favorite).toBe(false);
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await get('bea', path)).statusCode).toBe(404);
  expect(
    (
      await post('bea', path + '/' + saved.id + '/favorite', {
        favorite: false,
      })
    ).statusCode,
  ).toBe(404);
});
it('serializes competing edits, replays a creation safely and supports reversible archival', async () => {
  const { w } = await shared('Matlag', true);
  const path = recipes(w),
    input = recipe(),
    edit = path + '/' + input.id + '/edit';
  expect((await command('alex', path, input)).version).toBe(1);
  const results = await Promise.all(
    ['alex', 'bea'].map((who) =>
      post(who, edit, {
        ...input,
        title: who,
        expectedVersion: 1,
        archived: false,
      }),
    ),
  );
  expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  expect((await command('alex', path, input)).version).toBe(2);
  expect(
    (await post('alex', path, { ...input, title: 'Annan' })).statusCode,
  ).toBe(409);
  expect(
    (
      await command('bea', edit, {
        ...input,
        expectedVersion: 2,
        archived: true,
      })
    ).archived,
  ).toBe(true);
  expect(
    (
      await command('bea', edit, {
        ...input,
        expectedVersion: 3,
        archived: false,
      })
    ).archived,
  ).toBe(false);
  expect((await get('alex', path)).json().items).toHaveLength(1);
});
it('requires authentication and valid quantities, units, links, steps and servings', async () => {
  const path = recipes(people.alex!.personalWorkspaceId);
  expect((await app.inject(path)).statusCode).toBe(401);
  const r = recipe(),
    row = r.ingredients[0];
  for (const invalid of [
    { servings: 0 },
    { steps: [] },
    { ingredients: [] },
    { source: 'javascript:alert(1)' },
    { ingredients: [{ ...row, quantity: '-2' }] },
    { ingredients: [{ ...row, unit: 'cup' }] },
  ])
    expect((await post('alex', path, { ...r, ...invalid })).statusCode).toBe(
      400,
    );
  const doc = (await app.inject('/openapi.json')).json();
  expect(doc.paths['/api/workspaces/{id}/food/recipes'].post).toBeDefined();
});
it('limits active recipes, serializes the last place and pages the archive independently', async () => {
  const { w } = await shared('Stor samling', true),
    a = people.alex!.id;
  const { id, ...content } = recipe();
  await owner.query(
    'INSERT INTO kompass.recipes(workspace_id,id,created_by,content,initial_payload,archived) SELECT $1,gen_random_uuid(),$2,$3,$3,i>199 FROM generate_series(1,225)i',
    [w, a, JSON.stringify(content)],
  );
  const path = recipes(w);
  const answers = await Promise.all([
    post('alex', path, { id, ...content }),
    post('bea', path, recipe()),
  ]);
  expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 400]);
  const list = (await get('alex', path)).json();
  expect(list.items).toHaveLength(200);
  const archived = (await get('alex', path + '?archive=yes')).json();
  expect(archived.items).toHaveLength(25);
  expect(
    (await get('alex', path + '?archive=yes&after=' + archived.next)).json()
      .items,
  ).toHaveLength(1);
  const old = archived.items[0].id;
  const restore = () =>
    post('bea', path + '/' + old + '/edit', {
      ...content,
      id: old,
      expectedVersion: 1,
      archived: false,
    });
  expect((await restore()).json().code).toBe('RANGE_TOO_LARGE');
  const active = list.items[0].id;
  await command('alex', path + '/' + active + '/edit', {
    ...content,
    id: active,
    expectedVersion: 1,
    archived: true,
  });
  expect((await restore()).statusCode).toBe(200);
});
it('rejects malformed ingredient rows and steps at the database boundary', async () => {
  const { w } = await shared('Kontroller');
  const { id, ...content } = recipe();
  for (const bad of [
    { ingredients: [null] },
    { steps: [null] },
    { ingredients: [{ ...content.ingredients[0], unit: 'x' }] },
    { cook: -1 },
  ]) {
    await expect(
      withActor(runtime, people.alex!.id, (c) =>
        c.query(
          'INSERT INTO kompass.recipes(workspace_id,id,content,initial_payload) VALUES($1,$2,$3,$3)',
          [w, id, JSON.stringify({ ...content, ...bad })],
        ),
      ),
    ).rejects.toMatchObject({ code: '23514' });
  }
});
it('allows maintenance to restore edited records and rejects malformed Unicode', async () => {
  const { w } = await shared('Återläsning');
  const { id, ...content } = recipe();
  await owner.query(
    'INSERT INTO kompass.recipes(workspace_id,id,created_by,content,initial_payload,version) VALUES($1,$2,$3,$4,$5,2)',
    [
      w,
      id,
      people.alex!.id,
      JSON.stringify({ ...content, title: 'Ny' }),
      JSON.stringify(content),
    ],
  );
  expect((await get('alex', recipes(w))).json().items[0].title).toBe('Ny');
  expect((await post('alex', recipes(w), recipe('\ud800'))).statusCode).toBe(
    400,
  );
});
it('rejects forged creator and replay fields, cross-member favorite access and version skips under the restricted role', async () => {
  const { w } = await shared('Privata favoriter', true),
    r = recipe();
  await command('alex', recipes(w), r);
  await command('alex', recipes(w) + '/' + r.id + '/favorite', {
    favorite: true,
  });
  const run = (sql: string) =>
    withActor(runtime, people.bea!.id, (c) =>
      c.query(sql + ' WHERE workspace_id=$1', [w]),
    );
  expect((await run('SELECT * FROM kompass.recipe_favorites')).rowCount).toBe(
    0,
  );
  expect((await run('DELETE FROM kompass.recipe_favorites')).rowCount).toBe(0);
  for (const field of ['created_by', 'initial_payload'])
    await expect(
      run('UPDATE kompass.recipes SET ' + field + '=' + field),
    ).rejects.toMatchObject({ code: '42501' });
  await expect(
    run('UPDATE kompass.recipes SET version=version+2'),
  ).rejects.toThrow('CONFLICT');
});

const dinners = (w: string, week = '2026-12-28') =>
  root(w) + '/food/weeks/' + week;
const day = '2026-12-28',
  anotherDay = '2027-01-03';
const dinner = (recipeId: string) => ({
  action: 'recipe',
  date: day,
  expected: null,
  recipeId,
  recipeVersion: 1,
  servings: 2,
});
const note = {
  action: 'text',
  title: 'Soppa',
  date: day,
  expected: null,
  servings: 3,
};
it('persists shared dinner snapshots through edits and archival, refreshing only on explicit selection', async () => {
  const { w } = await shared('Julvecka', true);
  const original = recipe();
  const input = {
    ...original,
    ingredients: original.ingredients.map((row) => ({
      ...row,
      shoppingName: 'Tomater',
    })),
  };
  await command('alex', recipes(w), input);
  const url = dinners(w);
  const first = await command('bea', url, dinner(input.id));
  expect(first.meals[0]).toMatchObject({
    date: day,
    servings: 2,
    snapshot: {
      title: 'Tomatpasta',
      ingredients: [{ quantity: '0.5', shoppingName: 'Tomater' }],
    },
  });
  const checked = await command(
    'bea',
    shopping(w),
    mark((await basket(w)).items[0]),
  );
  const changed = {
    ...input,
    title: 'Ny pasta',
    ingredients: [{ ...input.ingredients[0], quantity: '2' }],
  };
  const update = recipes(w) + '/' + input.id + '/edit';
  await command('alex', update, {
    ...changed,
    archived: false,
    expectedVersion: 1,
  });
  const read = async () => (await get('bea', url)).json().meals[0];
  expect(await read()).toEqual(first.meals[0]);
  expect(await basket(w)).toEqual(checked);
  const token = first.meals[0].revision;
  await command('bea', url, {
    action: 'servings',
    date: day,
    expected: token,
    servings: 6,
  });
  const adjusted = await read();
  expect(adjusted.snapshot).toEqual(first.meals[0].snapshot);
  expect(adjusted.servings).toBe(6);
  expect(
    (
      await post('alex', url, {
        ...dinner(input.id),
        expected: adjusted.revision,
      })
    ).statusCode,
  ).toBe(409);
  await command('bea', url, {
    ...dinner(input.id),
    recipeVersion: 2,
    expected: adjusted.revision,
  });
  const refreshed = await read();
  expect(refreshed.snapshot.title).toBe('Ny pasta');
  expect((await basket(w)).items).toMatchObject([
    { name: 'Tomater', amount: '1', unit: 'kg', status: 'open' },
  ]);
  await command('alex', update, {
    ...changed,
    archived: true,
    expectedVersion: 2,
  });
  expect(await read()).toEqual(refreshed);
  expect(
    (
      await post('bea', url, {
        ...dinner(input.id),
        date: anotherDay,
        recipeVersion: 3,
      })
    ).statusCode,
  ).toBe(409);
  expect(
    (
      await command('bea', url, {
        date: day,
        action: 'copy',
        target: anotherDay,
        expected: refreshed.revision,
      })
    ).meals[1].snapshot,
  ).toEqual(refreshed.snapshot);
  const doubled = await basket(w);
  expect(doubled.items).toMatchObject([{ amount: '2', unit: 'kg' }]);
  await command('bea', shopping(w), mark(doubled.items[0]));
  await command('alex', dinners(w), { ...note, expected: refreshed.revision });
  expect((await basket(w, 'bea')).items).toMatchObject([
    {
      amount: '1',
      unit: 'kg',
      status: 'open',
      sources: [{ date: anotherDay }],
    },
  ]);
});
it('serializes competing writes and preserves occupied targets, distinct days and fresh revisions on removal and recreation', async () => {
  const { w } = await shared('Vinter', true),
    url = dinners(w);
  const results = await Promise.all(
    ['alex', 'bea'].map((who) => post(who, url, note)),
  );
  expect(results.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const before = (await get('alex', url)).json().meals[0];
  const move = {
    action: 'move',
    date: day,
    target: anotherDay,
    expected: before.revision,
  };
  await command('bea', url, {
    ...note,
    date: anotherDay,
    action: 'leftovers',
    title: '',
  });
  expect((await post('alex', url, move)).statusCode).toBe(409);
  const both = (await get('alex', url)).json().meals;
  expect(both).toMatchObject([
    { date: day, kind: 'text' },
    { date: anotherDay, kind: 'leftovers' },
  ]);
  await command('bea', url, {
    action: 'remove',
    date: anotherDay,
    expected: both[1].revision,
  });
  const moved = await command('alex', url, move);
  expect(moved.meals).toMatchObject([{ date: anotherDay, title: 'Soppa' }]);
  await command('bea', url, { ...note, action: 'out', title: '' });
  expect(
    (
      await post('alex', url, {
        action: 'remove',
        date: day,
        expected: before.revision,
      })
    ).statusCode,
  ).toBe(409);
  const cross = await command('bea', url, {
    ...move,
    action: 'copy',
    date: anotherDay,
    target: '2027-01-04',
    expected: moved.meals[0].revision,
  });
  expect(cross.meals).toHaveLength(2);
  expect(
    (await get('alex', dinners(w, '2027-01-04'))).json().meals,
  ).toMatchObject([{ date: '2027-01-04', title: 'Soppa' }]);
});
it('denies indirect reads, private associations, forged snapshots, revoked members and invalid dates', async () => {
  const { w, group } = await shared('Familj', true),
    privateId = people.alex!.personalWorkspaceId;
  const r = await command('alex', recipes(privateId), recipe('Hemlig'));
  await command('alex', dinners(privateId), dinner(r.id));
  expect((await get('bea', dinners(privateId))).statusCode).toBe(404);
  expect((await post('bea', dinners(privateId), note)).statusCode).toBe(404);
  expect((await post('alex', dinners(w), dinner(r.id))).statusCode).toBe(404);
  expect((await get('bea', dinners(w))).body).not.toContain('Hemlig');
  expect((await get('outsider', dinners(w))).statusCode).toBe(404);
  expect((await get('alex', dinners(w, '2027-01-01'))).statusCode).toBe(400);
  for (const body of [
    { ...note, title: ' ' },
    { ...note, servings: 101 },
    { ...dinner(r.id), recipeVersion: 2147483648 },
    { ...note, date: '2027-01-04' },
    { ...note, snapshot: r },
    { ...note, recipeId: r.id },
  ])
    expect((await post('bea', dinners(w), body)).statusCode).toBe(400);
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await get('bea', dinners(w))).statusCode).toBe(404);
  expect((await post('bea', dinners(w), note)).statusCode).toBe(404);
});
it('forces row security and blocks cross-workspace and forged version writes by the runtime role', async () => {
  const { w } = await shared('Privat');
  const r = await command('alex', recipes(w), recipe());
  await command('alex', dinners(w), dinner(r.id));
  expect(
    (
      await owner.query(
        "select relname from pg_class where relname in ('meal_recipe_versions','planned_meals') and relrowsecurity and relforcerowsecurity",
      )
    ).rowCount,
  ).toBe(2);
  for (const table of ['meal_recipe_versions', 'planned_meals']) {
    expect(
      await withActor(
        runtime,
        people.bea!.id,
        async (c) =>
          (
            await c.query(
              'select * from kompass.' + table + ' where workspace_id=$1',
              [w],
            )
          ).rowCount,
      ),
    ).toBe(0);
  }
  const execute = (sql: string, params: unknown[]) =>
    withActor(runtime, people.alex!.id, (c) => c.query(sql, params));
  await expect(
    execute(
      "insert into kompass.planned_meals(workspace_id,day,kind,servings,recipe_id,recipe_version) values($1,$2,'recipe',2,$3,1)",
      [people.alex!.personalWorkspaceId, anotherDay, r.id],
    ),
  ).rejects.toMatchObject({ code: '23503' });
  await expect(
    execute(
      "update kompass.meal_recipe_versions set content='{}' where workspace_id=$1",
      [w],
    ),
  ).rejects.toMatchObject({ code: '42501' });
  await expect(
    execute(
      "insert into kompass.meal_recipe_versions(workspace_id,recipe_id,version,content) values ($1,$2,99,'{}')",
      [w, r.id],
    ),
  ).rejects.toMatchObject({ code: '42501' });
});
it('returns recent planned recipes only from the same workspace and survives stale replacement rollback', async () => {
  const { w } = await shared('Historik', true);
  const { id } = await command('alex', recipes(w), recipe());
  const url = dinners(w, '2024-12-30');
  const start = await command('bea', url, {
    ...dinner(id),
    date: '2025-01-02',
  });
  expect(start.recent).toEqual([id]);
  const stale = {
    ...dinner(id),
    date: '2025-01-02',
    recipeVersion: 42,
    expected: start.meals[0].revision,
  };
  expect((await post('alex', url, stale)).statusCode).toBe(409);
  expect((await get('bea', url)).json()).toEqual(start);
  expect(
    (await get('alex', dinners(people.alex!.personalWorkspaceId))).json()
      .recent,
  ).not.toContain(id);
});

async function migrateThrough(migrationUrl: string, last: number) {
  const folder = await mkdtemp(join(tmpdir(), 'kompass-pre-food-'));
  try {
    await cp('packages/database/migrations', folder, { recursive: true });
    const path = join(folder, 'meta/_journal.json');
    const journal = JSON.parse(await readFile(path, 'utf8'));
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= last,
    );
    await writeFile(path, JSON.stringify(journal));
    await migrateDatabase(migrationUrl, { migrationsFolder: folder });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

const shopping = (w: string, week = '2026-12-28') =>
  root(w) + '/food/shopping/' + week;
const manual = (
  name = 'Kaffe',
  quantity: string | null = null,
  unit: string | null = null,
) => ({
  action: 'add',
  requestId: randomUUID(),
  item: { name, quantity, unit, category: 'Skafferi' },
});
const matching = () => {
  const r = recipe();
  return {
    ...r,
    ingredients: r.ingredients.map((row) => ({
      ...row,
      shoppingName: 'Tomater',
    })),
  };
};
const mark = (row: { id: string; revision: string }, status = 'purchased') => ({
  action: 'mark',
  requestId: randomUUID(),
  id: row.id,
  expected: row.revision,
  status,
});
async function basket(w: string, who = 'alex', week = '2026-12-28') {
  const r = await get(who, shopping(w, week));
  expect(r.statusCode, r.body).toBe(200);
  return r.json();
}
it('scales and reconciles meals, confirmed manual amounts and direct recipe versions with replay protection', async () => {
  const { w } = await shared('Inköp', true),
    url = shopping(w);
  const r = await command('alex', recipes(w), matching());
  const meal = await command('bea', dinners(w), dinner(r.id));
  expect((await basket(w)).items).toMatchObject([
    { name: 'Tomater', amount: '0,25', unit: 'kg', status: 'open' },
  ]);
  const added = manual('Ekologiska', '250', 'g');
  const add = { ...added, item: { ...added.item, shoppingName: 'Tomater' } };
  await command('alex', url, add);
  const direct = {
    action: 'recipe',
    requestId: randomUUID(),
    recipeId: r.id,
    recipeVersion: 1,
    servings: 4,
  };
  const result = await command('bea', url, direct);
  expect(result.items).toMatchObject([
    {
      amount: '1',
      unit: 'kg',
      sources: expect.arrayContaining([
        expect.objectContaining({ origin: 'meal', date: day }),
        expect.objectContaining({
          origin: 'manual',
          additionId: add.requestId,
        }),
        expect.objectContaining({
          origin: 'recipe',
          additionId: direct.requestId,
        }),
      ]),
    },
  ]);
  expect(await command('alex', url, add)).toEqual(result);
  expect(await command('bea', url, direct)).toEqual(result);
  expect(
    (await post('alex', url, { ...add, item: manual().item })).statusCode,
  ).toBe(409);
  const purchased = await command('bea', url, mark(result.items[0]));
  expect(purchased.items[0].status).toBe('purchased');
  const changed = await command('alex', dinners(w), {
    action: 'servings',
    date: day,
    expected: meal.meals[0].revision,
    servings: 6,
  });
  const increased = await basket(w, 'bea');
  expect(increased.items).toMatchObject([
    { amount: '1,5', unit: 'kg', status: 'open' },
  ]);
  expect((await post('alex', url, mark(result.items[0]))).statusCode).toBe(409);
  await command('bea', url, mark(increased.items[0], 'home'));
  await command('alex', dinners(w), {
    action: 'remove',
    date: day,
    expected: changed.meals[0].revision,
  });
  expect((await basket(w)).items).toMatchObject([
    { amount: '750', unit: 'g', status: 'open' },
  ]);
  await command('alex', url, {
    action: 'drop',
    id: direct.requestId,
    expected: result.additions.find(
      (a: { id: string }) => a.id === direct.requestId,
    ).revision,
    requestId: randomUUID(),
  });
  expect((await command('bea', url, direct)).items).toMatchObject([
    { amount: '250', unit: 'g' },
  ]);
});
it('invalidates checked state even if requirements change and revert without a read, including the target of a cross-week move', async () => {
  const { w } = await shared('Planering');
  const r = await command('alex', recipes(w), matching());
  const url = dinners(w);
  const saved = await command('alex', url, dinner(r.id));
  const next = '2027-01-04';
  const extra = manual('Tomater', '1', 'kg');
  const dest = await command('alex', shopping(w, next), {
    ...extra,
    item: { ...extra.item, shoppingName: 'Tomater' },
  });
  await command('alex', shopping(w, next), mark(dest.items[0], 'home'));
  await command('alex', shopping(w), mark((await basket(w)).items[0]));
  const copy = await command('alex', url, {
    action: 'copy',
    date: day,
    target: anotherDay,
    expected: saved.meals[0].revision,
  });
  await command('alex', url, {
    action: 'remove',
    date: anotherDay,
    expected: copy.meals[1].revision,
  });
  expect((await basket(w)).items[0].status).toBe('open');
  await command('alex', url, {
    action: 'move',
    date: day,
    target: next,
    expected: saved.meals[0].revision,
  });
  expect((await basket(w)).items).toHaveLength(0);
  expect((await basket(w, 'alex', next)).items).toMatchObject([
    { amount: '1,25', status: 'open' },
  ]);
});
it('protects concurrent individual changes and clears only reviewed purchases, with undo, editing and period isolation', async () => {
  const { w } = await shared('Handla', true),
    url = shopping(w);
  const a = manual(),
    b = manual('Bröd');
  const start = await command('alex', url, a);
  const [left, right] = await Promise.all([
    post('bea', url, mark(start.items[0])),
    post('alex', url, b),
  ]);
  expect([left.statusCode, right.statusCode]).toEqual([200, 200]);
  const list = await basket(w);
  expect(list.items).toHaveLength(2);
  const coffee = list.items.find((i: { name: string }) => i.name === 'Kaffe');
  expect(coffee.status).toBe('purchased');
  const undo = await command('bea', url, mark(coffee, 'open'));
  const open = undo.items.find((i: { name: string }) => i.name === 'Kaffe');
  const competing = await Promise.all([
    post('alex', url, mark(open)),
    post('bea', url, mark(open, 'home')),
  ]);
  expect(competing.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const updated = (await basket(w)).items.find(
    (i: { name: string }) => i.name === 'Kaffe',
  );
  const bought = await command('alex', url, mark(updated));
  const checked = bought.items.find(
    (i: { name: string }) => i.name === 'Kaffe',
  );
  const clear = {
    action: 'clear',
    purchased: [{ id: checked.id, expected: checked.revision }],
    requestId: randomUUID(),
  };
  await command(
    'bea',
    url,
    mark(bought.items.find((i: { name: string }) => i.name === 'Bröd')),
  );
  const cleared = await command('alex', url, clear);
  expect(cleared.items).toHaveLength(1);
  expect(cleared.items[0]).toMatchObject({ name: 'Bröd', status: 'purchased' });
  expect(await basket(w, 'bea')).toEqual(cleared);
  const edit = {
    action: 'edit',
    requestId: randomUUID(),
    id: a.requestId,
    expected: start.additions[0].revision,
    item: manual('Kaffe', '2', 'package').item,
  };
  const reopened = await command('bea', url, edit);
  expect(reopened.items).toContainEqual(
    expect.objectContaining({ name: 'Kaffe', status: 'open', amount: '2' }),
  );
  expect(
    (await post('alex', url, { ...edit, requestId: randomUUID() })).statusCode,
  ).toBe(409);
  const other = await command('bea', shopping(w, '2027-01-04'), a);
  expect(other.items[0].status).toBe('open');
  expect(
    (await post('alex', shopping(w, '2027-01-04'), mark(open))).statusCode,
  ).toBe(409);
});
it('denies private shopping projections, stale membership, cross-workspace recipe imports, forged and malformed contributions', async () => {
  const { w, group } = await shared('Grannar', true);
  const personal = people.alex!.personalWorkspaceId,
    r = await command('alex', recipes(personal), recipe('Privat rätt'));
  await command('alex', shopping(personal), manual('Privat vara'));
  expect((await get('bea', shopping(personal))).statusCode).toBe(404);
  expect((await post('bea', shopping(personal), manual())).statusCode).toBe(
    404,
  );
  expect(
    (
      await post('alex', shopping(w), {
        action: 'recipe',
        requestId: randomUUID(),
        recipeId: r.id,
        recipeVersion: 1,
        servings: 1,
      })
    ).statusCode,
  ).toBe(404);
  for (const bad of [
    manual('', '1', 'piece'),
    manual('Mjöl', '1'),
    manual('Mjöl', '-1', 'g'),
    { ...manual(), workspaceId: personal },
  ])
    expect((await post('bea', shopping(w), bad)).statusCode).toBe(400);
  expect((await basket(w, 'bea')).items).toHaveLength(0);
  const add = manual();
  await command('bea', shopping(w), add);
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await post('bea', shopping(w), add)).statusCode).toBe(404);
  expect((await get('bea', shopping(w))).statusCode).toBe(404);
});
it('enforces database row policies and foreign keys for added groceries and versioned recipe references', async () => {
  const { w } = await shared('Behörighet');
  const r = await command('alex', recipes(w), recipe());
  await command('alex', dinners(w), dinner(r.id));
  const saved = await command('alex', shopping(w), manual());
  await command('alex', shopping(w), mark(saved.items[0]));
  for (const table of [
    'shopping_additions',
    'shopping_marks',
    'shopping_requests',
  ]) {
    expect(
      (
        await owner.query(
          "select 1 from pg_class where relnamespace='kompass'::regnamespace and relname=$1 and relrowsecurity and relforcerowsecurity",
          [table],
        )
      ).rowCount,
    ).toBe(1);
    expect(
      await withActor(
        runtime,
        people.bea!.id,
        async (c) =>
          (
            await c.query(
              'select * from kompass.' + table + ' where workspace_id=$1',
              [w],
            )
          ).rowCount,
      ),
    ).toBe(0);
  }
  const insert =
    'insert into kompass.shopping_additions(workspace_id,week_start,id,recipe_id,recipe_version,servings) values($1,$2,$3,$4,1,2)';
  await expect(
    withActor(runtime, people.alex!.id, (c) =>
      c.query(insert, [
        people.alex!.personalWorkspaceId,
        day,
        randomUUID(),
        r.id,
      ]),
    ),
  ).rejects.toMatchObject({ code: '23503' });
  await expect(
    withActor(runtime, people.bea!.id, (c) =>
      c.query(insert, [w, day, randomUUID(), r.id]),
    ),
  ).rejects.toMatchObject({ code: '42501' });
});
it('protects progress when a workspace URL uses uppercase UUID characters', async () => {
  const { w } = await shared('Versaler');
  const url = shopping(w);
  const added = await command('alex', url, manual());
  const checked = await command('alex', url, mark(added.items[0]));
  expect(await basket(w.toUpperCase())).toEqual(checked);
  await command('alex', dinners(w.toUpperCase()), note);
  expect(await basket(w)).toEqual(checked);
});
it('rejects delayed checks even when adding then removing another source restores the initial quantity', async () => {
  const { w } = await shared('Ångrat tillägg', true);
  const url = shopping(w);
  const source = () => ({
    ...manual(),
    item: { ...manual('Mjöl', '1', 'kg').item, shoppingName: 'Mjöl' },
  });
  const start = await command('alex', url, source());
  const delayed = mark(start.items[0]);
  await command('bea', url, mark(start.items[0]));
  const second = source();
  const both = await command('alex', url, second);
  const extra = both.additions.find(
    (v: { id: string }) => v.id === second.requestId,
  );
  await command('alex', url, {
    action: 'drop',
    id: extra.id,
    expected: extra.revision,
    requestId: randomUUID(),
  });
  expect((await post('bea', url, delayed)).statusCode).toBe(409);
  expect((await basket(w)).items[0].status).toBe('open');
});
it('reopens a single package after the shopping identity is replaced', async () => {
  const { w } = await shared('Ändrad vara');
  const url = shopping(w);
  const item = {
    ...manual('Torrvara', '1', 'package').item,
    shoppingName: 'Ris',
  };
  const start = await command('alex', url, { ...manual(), item });
  await command('alex', url, mark(start.items[0], 'home'));
  const result = await command('alex', url, {
    action: 'edit',
    id: start.additions[0].id,
    expected: start.additions[0].revision,
    item: { ...item, shoppingName: 'Pasta' },
    requestId: randomUUID(),
  });
  expect(result.items[0]).toMatchObject({ name: 'Pasta', status: 'open' });
});
it('shares the grocery but hides the command receipt from another active member', async () => {
  const { w } = await shared('Kvitto', true);
  const add = manual();
  await command('alex', shopping(w), add);
  expect((await basket(w, 'bea')).items[0].name).toBe('Kaffe');
  expect(
    await withActor(
      runtime,
      people.bea!.id,
      async (c) =>
        (
          await c.query(
            'select * from kompass.shopping_requests where workspace_id=$1',
            [w],
          )
        ).rowCount,
    ),
  ).toBe(0);
  expect((await post('bea', shopping(w), add)).statusCode).toBe(409);
});

const assign = (
  who: string,
  plannedDate = '2026-12-27',
  expectedVersion: number | null = null,
) => ({
  action: 'assign',
  requestId: randomUUID(),
  assigneeId: people[who]!.id,
  plannedDate,
  expectedVersion,
});
it('links one shopping week to a real task and retains task-side edits across reassignment, retries and archival', async () => {
  const { w } = await shared('Handla tillsammans', true);
  const url = shopping(w);
  const tasks = root(w) + '/tasks';
  const summary = async () =>
    (await get('bea', root(w) + '/everyday-summary')).json().shopping;
  const before = await basket(w);
  expect(before.task).toBeNull();
  expect(before.assignees.map((m: { id: string }) => m.id).sort()).toEqual(
    [people.alex!.id, people.bea!.id].sort(),
  );
  const first = assign('bea');
  const result = await command('alex', url, first);
  const task = result.task;
  expect(task).toMatchObject({
    title: 'Handla mat',
    assigneeName: 'bea',
    plannedDate: '2026-12-27',
    status: 'planned',
    version: 1,
  });
  expect(await command('alex', url, first)).toEqual(result);
  expect(await summary()).toMatchObject({
    week: day,
    title: 'Handla mat',
    assigneeName: 'bea',
    plannedDate: first.plannedDate,
  });
  const readTasks = async () => (await get('alex', tasks)).json().tasks;
  const [original] = await readTasks();
  expect(original.id).toBe(task.id);
  const edit = tasks + '/' + task.id + '/edit';
  const changed = await command('bea', edit, {
    ...original,
    expectedVersion: 1,
    title: 'Handla på torget',
    description: 'Kom ihåg väskan',
    priority: 'high',
    status: 'in_progress',
  });
  expect((await post('alex', url, assign('alex', day, 1))).statusCode).toBe(
    409,
  );
  expect((await basket(w)).task).toMatchObject({
    version: 2,
    title: changed.title,
  });
  const next = assign('alex', '2027-01-02', 2);
  const saved = await command('bea', url, next);
  expect(saved.task).toMatchObject({
    id: task.id,
    version: 3,
    plannedDate: next.plannedDate,
    assigneeName: 'alex',
    status: 'in_progress',
  });
  expect((await command('alex', url, first)).task).toEqual(saved.task);
  expect(await readTasks()).toMatchObject([
    {
      ...changed,
      version: 3,
      assigneeId: next.assigneeId,
      assigneeName: 'alex',
      plannedDate: next.plannedDate,
    },
  ]);
  expect(await summary()).toMatchObject({
    title: changed.title,
    assigneeName: 'alex',
    plannedDate: next.plannedDate,
  });
  const calendar = (
    await get('bea', root(w) + '/calendar/view?from=2026-12-26&to=2027-01-04')
  ).json();
  expect(calendar.tasks).toMatchObject([
    { id: task.id, plannedDate: next.plannedDate },
  ]);
  expect(calendar.events).toHaveLength(0);
  await command('alex', edit, {
    ...(await readTasks())[0],
    expectedVersion: 3,
    archived: true,
  });
  expect((await basket(w)).task.archived).toBe(true);
  expect(await summary()).toBeNull();
  expect((await post('bea', url, assign('bea', day, 4))).statusCode).toBe(409);
  expect(await readTasks()).toHaveLength(1);
});
it('serializes competing shopping assignments, separates weeks and rejects invalid members, departed members and private writes', async () => {
  const { w, group } = await shared('Inköpsansvar', true);
  const url = shopping(w);
  const personal = people.alex!.personalWorkspaceId;
  expect(
    (await post('bea', shopping(personal), assign('bea'))).statusCode,
  ).toBe(404);
  expect(
    (await post('alex', shopping(personal), assign('bea'))).statusCode,
  ).toBe(400);
  const own = await command('alex', shopping(personal), assign('alex'));
  expect(own.assignees).toEqual([{ id: people.alex!.id, name: 'alex' }]);
  expect((await post('alex', url, assign('outsider'))).statusCode).toBe(400);
  expect(
    (await post('alex', url, { ...assign('alex'), taskId: own.task.id }))
      .statusCode,
  ).toBe(400);
  const competing = await Promise.all([
    post('bea', url, assign('bea')),
    post('alex', url, assign('alex')),
  ]);
  expect(competing.map((r) => r.statusCode).sort()).toEqual([200, 409]);
  const saved = await basket(w);
  expect(saved.task.id).not.toBe(own.task.id);
  const week2 = shopping(w, '2027-01-04');
  const next = assign('bea', '2027-01-04');
  expect((await command('bea', week2, next)).task.id).not.toBe(saved.task.id);
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await post('bea', week2, next)).statusCode).toBe(404);
  expect((await get('bea', root(w) + '/everyday-summary')).statusCode).toBe(
    404,
  );
  expect((await post('alex', week2, assign('bea', day, 1))).statusCode).toBe(
    400,
  );
  expect(
    (await command('alex', week2, assign('alex', day, 1))).task.assigneeName,
  ).toBe('alex');
  expect((await get('alex', root(w) + '/tasks')).json().tasks).toHaveLength(2);
});
it('enforces forced RLS, unique task ownership and same-workspace shopping links in PostgreSQL', async () => {
  const { w } = await shared('Veckolänk');
  const saved = await command('alex', shopping(w), assign('alex'));
  const check = await owner.query(
    "select relforcerowsecurity,relrowsecurity from pg_class where oid='kompass.shopping_tasks'::regclass",
  );
  expect(check.rows[0]).toEqual({
    relforcerowsecurity: true,
    relrowsecurity: true,
  });
  expect(
    await withActor(
      runtime,
      people.bea!.id,
      async (c) =>
        (
          await c.query(
            'SELECT * FROM kompass.shopping_tasks WHERE workspace_id=$1',
            [w],
          )
        ).rowCount,
    ),
  ).toBe(0);
  const insert = (who: string, workspace: string) =>
    withActor(runtime, people[who]!.id, (c) =>
      c.query(
        "INSERT INTO kompass.shopping_tasks(workspace_id,week_start,task_id) VALUES($1,'2027-01-04',$2)",
        [workspace, saved.task.id],
      ),
    );
  await expect(insert('bea', w)).rejects.toMatchObject({ code: '42501' });
  await expect(
    insert('alex', people.alex!.personalWorkspaceId),
  ).rejects.toMatchObject({ code: '23503' });
  await expect(insert('alex', w)).rejects.toMatchObject({ code: '23505' });
});
it('highlights the nearest upcoming shopping date, identifies former members and follows task lifecycle', async () => {
  const { w, group } = await shared('Flera veckor', true);
  const read = async () =>
    (await get('alex', root(w) + '/everyday-summary')).json().shopping;
  const first = await command('alex', shopping(w), assign('bea', '2099-01-03'));
  const other = await command(
    'alex',
    shopping(w, '2027-01-04'),
    assign('alex', '2099-01-10'),
  );
  const edit = async (id: string, patch: object) => {
    const task = (await get('alex', root(w) + '/tasks'))
      .json()
      .tasks.find((t: { id: string }) => t.id === id);
    return command('alex', root(w) + '/tasks/' + id + '/edit', {
      ...task,
      expectedVersion: task.version,
      ...patch,
    });
  };
  expect((await read()).week).toBe(day);
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect(await read()).toMatchObject({
    week: day,
    assigneeName: 'bea',
    former: true,
  });
  await edit(first.task.id, { status: 'paused' });
  expect(await read()).toMatchObject({ week: '2027-01-04', former: false });
  await edit(other.task.id, { plannedDate: null, assigneeId: null });
  expect(await read()).toMatchObject({
    plannedDate: null,
    assigneeName: null,
    former: false,
  });
  const done = await edit(other.task.id, { status: 'completed' });
  expect(await read()).toBeNull();
  expect(
    (
      await post(
        'alex',
        shopping(w, '2027-01-04'),
        assign('alex', day, done.version),
      )
    ).statusCode,
  ).toBe(409);
});

const dashboard = (w: string) => root(w) + '/food/dashboard';
it('projects only this workspace’s current civil week, bounded open groceries and the actual shopping assignment', async () => {
  const { w, group } = await shared('Mat på startsidan', true);
  const scope = dashboard(w);
  const { currentWeek, asOf } = (
    await get('alex', root(w) + '/weekly/context')
  ).json();
  const r = await command('alex', recipes(w), {
    ...recipe('Veckopasta'),
    description: 'Endast i receptet',
  });
  await command('bea', dinners(w, currentWeek), {
    ...dinner(r.id),
    date: asOf,
  });
  const list = shopping(w, currentWeek);
  const assigned = await command('alex', list, assign('bea', asOf));
  const read = async (who: string) => {
    const response = await get(who, scope);
    expect(response.statusCode, response.body).toBe(200);
    return response.json();
  };
  const initial = await read('bea');
  expect(initial).toMatchObject({
    week: currentWeek,
    today: asOf,
    meals: [
      {
        date: asOf,
        kind: 'recipe',
        title: 'Veckopasta',
        servings: 2,
        prep: 10,
        cook: 20,
      },
    ],
    shopping: {
      total: 1,
      remaining: 1,
      assignee: 'bea',
      plannedDate: asOf,
      items: [{ name: 'Tomater', unit: 'kg', amount: '0,25' }],
    },
  });
  expect(JSON.stringify(initial)).not.toContain('Endast i receptet');
  expect(initial.shopping.items[0]).not.toHaveProperty('sources');
  expect(initial.shopping.items[0].revision).toBe(assigned.items[0].revision);
  await command('bea', list, mark(initial.shopping.items[0]));
  for (let i = 1; i <= 5; i++)
    await command('alex', list, manual('Kaffe ' + i));
  const fresh = await read('alex');
  expect(fresh.shopping).toMatchObject({ total: 6, remaining: 5 });
  expect(fresh.shopping.items).toHaveLength(4);
  expect(
    fresh.shopping.items.every((item: { name: string }) =>
      item.name.startsWith('Kaffe'),
    ),
  ).toBe(true);
  const personal = people.diner!.personalWorkspaceId;
  await command(
    'diner',
    shopping(personal, currentWeek),
    manual('Privat vara'),
  );
  await command('diner', dinners(personal, currentWeek), {
    ...note,
    date: asOf,
    title: 'Privat middag',
  });
  expect(JSON.stringify(await read('bea'))).not.toContain('Privat');
  expect((await get('bea', dashboard(personal))).statusCode).toBe(404);
  expect((await get('outsider', scope)).statusCode).toBe(404);
  expect(
    (await post('bea', shopping(personal, currentWeek), manual())).statusCode,
  ).toBe(404);
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await get('bea', scope)).statusCode).toBe(404);
  expect((await read('alex')).shopping.former).toBe(true);
});
it('shows only scoped dinner titles on civil calendar dates and retains the planned version', async () => {
  const { w, group } = await shared('Middagar', true);
  const r = recipe('Sparad rätt');
  await command('alex', recipes(w), r);
  await command('bea', dinners(w), dinner(r.id));
  await command('alex', dinners(w), {
    ...note,
    date: anotherDay,
    action: 'leftovers',
    title: 'Från igår',
  });
  await command('alex', recipes(w) + '/' + r.id + '/edit', {
    ...r,
    expectedVersion: 1,
    archived: false,
    title: 'Oplanerad version',
  });
  const view = (workspace: string, to = '2027-01-04') =>
    root(workspace) + '/calendar/view?from=' + day + '&to=' + to;
  const full = (await get('bea', view(w))).json();
  expect(full.dinners).toEqual([
    { date: day, title: 'Sparad rätt', kind: 'recipe' },
    { date: anotherDay, title: 'Från igår', kind: 'leftovers' },
  ]);
  expect(full.events).toHaveLength(0);
  expect((await get('bea', view(w, anotherDay))).json().dinners).toHaveLength(
    1,
  );
  const personal = people.alex!.personalWorkspaceId;
  await command('alex', dinners(personal), {
    ...note,
    date: anotherDay,
    title: 'Privat',
  });
  expect((await get('bea', view(personal))).statusCode).toBe(404);
  expect(JSON.stringify((await get('bea', view(w))).json())).not.toContain(
    'Privat',
  );
  await groups.removeMember(people.alex!.id, group, people.bea!.id);
  expect((await get('bea', view(w))).statusCode).toBe(404);
});
