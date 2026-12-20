import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { beforeEach, afterEach, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from './migrate';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
let name: string;
let url: string;
let directory: string;
let db: pg.Pool;
const initial = `CREATE TABLE upgrade_fixture (id integer PRIMARY KEY, note text NOT NULL, amount numeric(12,2) NOT NULL, created_at timestamptz NOT NULL);\n--> statement-breakpoint\nGRANT SELECT ON upgrade_fixture TO kompass_app;`;
async function folder(scripts: string[]) {
  await mkdir(join(directory, 'meta'), { recursive: true });
  await writeFile(
    join(directory, 'meta/_journal.json'),
    JSON.stringify({
      version: '7',
      dialect: 'postgresql',
      entries: scripts.map((_, idx) => ({
        idx,
        version: '7',
        when: 1000 + idx,
        tag: `migration_${idx}`,
        breakpoints: true,
      })),
    }),
  );
  for (const [idx, sql] of scripts.entries())
    await writeFile(join(directory, `migration_${idx}.sql`), sql);
  return { migrationsFolder: directory };
}
beforeEach(async () => {
  name = 'kompass_upgrade_' + randomUUID().replaceAll('-', '');
  await admin.query(`CREATE DATABASE "${name}"`);
  const target = new URL(base);
  target.pathname = '/' + name;
  url = target.toString();
  db = new pg.Pool({ connectionString: url });
  directory = await mkdtemp(join(tmpdir(), 'kompass-migrations-'));
});
afterEach(async () => {
  await db.end();
  await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  await rm(directory, { recursive: true, force: true });
});
afterAll(() => admin.end());
async function seed() {
  await migrateDatabase(url, await folder([initial]));
  await db.query(
    "INSERT INTO upgrade_fixture VALUES (7, 'Fiktiv familj – lugn & återhämtning', 1234.56, '2026-03-29T00:30:00Z')",
  );
}
it('preserves rows, exact values, constraints and runtime grants across upgrade/replay', async () => {
  await seed();
  const before = (await db.query('SELECT * FROM upgrade_fixture')).rows;
  const options = await folder([
    initial,
    'ALTER TABLE upgrade_fixture ADD COLUMN archived boolean NOT NULL DEFAULT false;',
  ]);
  await migrateDatabase(url, options);
  await migrateDatabase(url, options);
  expect(
    (await db.query('SELECT id,note,amount,created_at FROM upgrade_fixture'))
      .rows,
  ).toEqual(before);
  expect((await db.query('SELECT archived FROM upgrade_fixture')).rows).toEqual(
    [{ archived: false }],
  );
  await expect(
    db.query(
      "INSERT INTO upgrade_fixture(id,note,amount,created_at) VALUES(7,'duplicate',1,now())",
    ),
  ).rejects.toThrow();
  expect(
    (
      await db.query(
        "SELECT has_table_privilege('kompass_app','upgrade_fixture','SELECT') AS read, has_table_privilege('kompass_app','upgrade_fixture','UPDATE') AS write",
      )
    ).rows,
  ).toEqual([{ read: true, write: false }]);
  expect(
    (await db.query('SELECT * FROM drizzle.__drizzle_migrations')).rowCount,
  ).toBe(2);
});
it('rolls back a failed upgrade and succeeds on a corrected retry', async () => {
  await seed();
  const before = (await db.query('SELECT * FROM upgrade_fixture')).rows;
  const broken = await folder([
    initial,
    'ALTER TABLE upgrade_fixture ADD COLUMN archived boolean;\n--> statement-breakpoint\nUPDATE upgrade_fixture SET note = NULL;',
  ]);
  await expect(migrateDatabase(url, broken)).rejects.toThrow();
  expect((await db.query('SELECT * FROM upgrade_fixture')).rows).toEqual(
    before,
  );
  expect(
    (
      await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name='upgrade_fixture' AND column_name='archived'",
      )
    ).rows,
  ).toEqual([]);
  expect(
    (await db.query('SELECT * FROM drizzle.__drizzle_migrations')).rowCount,
  ).toBe(1);
  await migrateDatabase(
    url,
    await folder([
      initial,
      'ALTER TABLE upgrade_fixture ADD COLUMN archived boolean NOT NULL DEFAULT false;',
    ]),
  );
  expect((await db.query('SELECT archived FROM upgrade_fixture')).rows).toEqual(
    [{ archived: false }],
  );
});
it('rejects edited applied history before executing a pending upgrade', async () => {
  await seed();
  const options = await folder([
    initial + '\n-- changed applied migration',
    'ALTER TABLE upgrade_fixture ADD COLUMN unexpected text;',
  ]);
  await expect(migrateDatabase(url, options)).rejects.toThrow('history');
  expect(
    (
      await db.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name='upgrade_fixture' AND column_name='unexpected'",
      )
    ).rows,
  ).toEqual([]);
  expect(
    (await db.query('SELECT * FROM drizzle.__drizzle_migrations')).rowCount,
  ).toBe(1);
});
it('serializes competing runners so one upgrade is applied exactly once', async () => {
  await seed();
  const options = await folder([
    initial,
    'SELECT pg_sleep(0.1);\n--> statement-breakpoint\nALTER TABLE upgrade_fixture ADD COLUMN archived boolean NOT NULL DEFAULT false;',
  ]);
  await expect(
    Promise.all([migrateDatabase(url, options), migrateDatabase(url, options)]),
  ).resolves.toEqual([undefined, undefined]);
  expect(
    (await db.query('SELECT * FROM drizzle.__drizzle_migrations')).rowCount,
  ).toBe(2);
  expect((await db.query('SELECT archived FROM upgrade_fixture')).rows).toEqual(
    [{ archived: false }],
  );
});

it.each([999, 1000])(
  'rejects a pending timestamp %i that would silently skip SQL',
  async (when) => {
    await seed();
    const options = await folder([
      initial,
      'ALTER TABLE upgrade_fixture ADD COLUMN unexpected text;',
    ]);
    const journal = JSON.parse(
      await readFile(join(directory, 'meta/_journal.json'), 'utf8'),
    );
    journal.entries[1].when = when;
    await writeFile(
      join(directory, 'meta/_journal.json'),
      JSON.stringify(journal),
    );
    await expect(migrateDatabase(url, options)).rejects.toThrow('order');
    expect(
      (await db.query('SELECT * FROM drizzle.__drizzle_migrations')).rowCount,
    ).toBe(1);
  },
);
it('rechecks files after waiting for another migration runner', async () => {
  await seed();
  const options = await folder([
    initial,
    'ALTER TABLE upgrade_fixture ADD COLUMN unexpected text;',
  ]);
  const blocker = await db.connect();
  await blocker.query('SELECT pg_advisory_lock(1263497296,1)');
  const result = migrateDatabase(url, options).then(
    () => null,
    (error) => error as Error,
  );
  try {
    await expect
      .poll(async () =>
        Number(
          (
            await db.query(
              "SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND classid=1263497296 AND objid=1 AND granted=false",
            )
          ).rows[0].count,
        ),
      )
      .toBe(1);
    await writeFile(
      join(directory, 'migration_0.sql'),
      initial + '\n-- changed while waiting',
    );
  } finally {
    await blocker.query('SELECT pg_advisory_unlock(1263497296,1)');
    blocker.release();
  }
  expect(await result).toMatchObject({
    message: expect.stringContaining('history'),
  });
  expect(
    (await db.query('SELECT * FROM drizzle.__drizzle_migrations')).rowCount,
  ).toBe(1);
});
