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
  await migrateDatabase(migrationUrl);
  await migrateDatabase(migrationUrl);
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
