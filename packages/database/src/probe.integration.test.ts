import { mkdtemp, mkdir, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import journal from '../migrations/meta/_journal.json';
import pg from 'pg';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { createDatabase } from './probe';
import { migrateDatabase } from './migrate';
const base = process.env.TEST_DATABASE_URL;
if (!base)
  throw new Error(
    'TEST_DATABASE_URL must point to a dedicated local test server',
  );
const admin = new pg.Pool({ connectionString: base });
let name: string;
let ownerUrl: string;
let runtimeUrl: string;
let database: ReturnType<typeof createDatabase>;
beforeEach(async () => {
  name = 'kompass_test_' + randomUUID().replaceAll('-', '');
  await admin.query(`CREATE DATABASE "${name}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  ownerUrl = url.toString();
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtimeUrl = url.toString();
  database = createDatabase(runtimeUrl);
});
afterEach(async () => {
  await database.close();
  await admin.query(`DROP DATABASE "${name}"`);
});
import { afterAll } from 'vitest';
afterAll(() => admin.end());
it('rejects a database missing the required migration', async () => {
  await expect(database.probe()).rejects.toThrow();
});
it('applies migrations, permits restricted readiness and safely replays', async () => {
  await migrateDatabase(ownerUrl);
  await expect(database.probe()).resolves.toBeUndefined();
  const before = await database.pool.query(
    'SELECT hash, created_at FROM drizzle.__drizzle_migrations',
  );
  expect(before.rows).toHaveLength(journal.entries.length);
  await migrateDatabase(ownerUrl);
  expect(
    (
      await database.pool.query(
        'SELECT hash, created_at FROM drizzle.__drizzle_migrations',
      )
    ).rows,
  ).toEqual(before.rows);
  await expect(
    database.pool.query('CREATE TABLE kompass.forbidden(id int)'),
  ).rejects.toThrow();
  await expect(
    database.pool.query('DELETE FROM drizzle.__drizzle_migrations'),
  ).rejects.toThrow();
});
it('rejects an unreachable database', async () => {
  const down = createDatabase(
    'postgres://invalid:invalid@127.0.0.1:1/unreachable',
  );
  try {
    await expect(down.probe()).rejects.toThrow();
  } finally {
    await down.close();
  }
});

it('rejects an old database that lacks identity and group tables', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'kompass-old-schema-'));
  try {
    await mkdir(join(folder, 'meta'));
    await copyFile(
      new URL('../migrations/0000_runtime_schema.sql', import.meta.url),
      join(folder, '0000_runtime_schema.sql'),
    );
    await writeFile(
      join(folder, 'meta/_journal.json'),
      JSON.stringify({
        version: '7',
        dialect: 'postgresql',
        entries: [
          {
            idx: 0,
            version: '7',
            when: 1797760000000,
            tag: '0000_runtime_schema',
            breakpoints: true,
          },
        ],
      }),
    );
    await migrateDatabase(ownerUrl, { migrationsFolder: folder });
    await expect(database.probe()).rejects.toThrow(
      'Required migration unavailable',
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
it('upgrades existing account/group data without merging identities and requires the new recipient migration', async () => {
  const { createGroupStore } = await import('./groups');
  const { createHash } = await import('node:crypto');
  const folder = await mkdtemp(join(tmpdir(), 'kompass-identity-upgrade-'));
  try {
    await mkdir(join(folder, 'meta'));
    for (const tag of ['0000_runtime_schema', '0001_identity_groups'])
      await copyFile(
        new URL('../migrations/' + tag + '.sql', import.meta.url),
        join(folder, tag + '.sql'),
      );
    await writeFile(
      join(folder, 'meta/_journal.json'),
      JSON.stringify({
        version: '7',
        dialect: 'postgresql',
        entries: [
          {
            idx: 0,
            version: '7',
            when: 1797760000000,
            tag: '0000_runtime_schema',
            breakpoints: true,
          },
          {
            idx: 1,
            version: '7',
            when: 1797760001000,
            tag: '0001_identity_groups',
            breakpoints: true,
          },
        ],
      }),
    );
    await migrateDatabase(ownerUrl, { migrationsFolder: folder });
    const store = createGroupStore(database.pool);
    const identity = {
      issuer: 'fixture',
      email: 'shared@example.test',
      emailVerified: true,
      displayName: 'Test',
    };
    const a = await store.provision({ ...identity, subject: 'a' });
    const b = await store.provision({ ...identity, subject: 'b' });
    const g = await store.create(a, 'Bevarad grupp');
    const token = createHash('sha256')
      .update('fictional-upgrade-invite')
      .digest('hex');
    await store.createInvitation(a, g, identity.email, token);
    await expect(database.probe()).rejects.toThrow(
      'Required migration unavailable',
    );
    await migrateDatabase(ownerUrl);
    await expect(database.probe()).resolves.toBeUndefined();
    expect(await store.provision({ ...identity, subject: 'a' })).toBe(a);
    expect(await store.provision({ ...identity, subject: 'b' })).toBe(b);
    expect((await store.detail(a, g))?.name).toBe('Bevarad grupp');
    expect((await store.profile(a))?.personalWorkspaceId).not.toBe(
      (await store.profile(b))?.personalWorkspaceId,
    );
    await expect(store.acceptInvitation(b, token)).rejects.toThrow(
      'INVALID_INVITATION',
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

it.each(['navigation', 'shopping', 'weekly', 'divergent'] as const)(
  'validates the %s branch without rewriting applied migration identities',
  async (branch) => {
    const { createGroupStore } = await import('./groups');
    const { createShoppingStore } = await import('./shopping');
    const { createWeeklyStore } = await import('./weekly');
    const { cp, appendFile } = await import('node:fs/promises');
    const folder = await mkdtemp(join(tmpdir(), 'kompass-merged-'));
    const entries = journal.entries.slice(0, 22);
    if (branch === 'navigation') entries.push(...journal.entries.slice(22, 26));
    else {
      entries.push({ ...journal.entries[26]!, idx: 22, when: 1797760009015 });
      if (branch === 'weekly')
        entries.push({ ...journal.entries[27]!, idx: 23, when: 1797760009016 });
    }
    try {
      await cp(new URL('../migrations/', import.meta.url), folder, {
        recursive: true,
      });
      await writeFile(
        join(folder, 'meta/_journal.json'),
        JSON.stringify({ ...journal, entries }),
      );
      if (branch === 'divergent')
        await appendFile(
          join(folder, '0026_shopping_tasks.sql'),
          '\n-- unexpected SQL drift\n',
        );
      await migrateDatabase(ownerUrl, { migrationsFolder: folder });
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
    const history = async () =>
      (
        await database.pool.query(
          'SELECT hash,created_at FROM drizzle.__drizzle_migrations ORDER BY created_at',
        )
      ).rows;
    const before = await history();
    if (branch === 'divergent') {
      await expect(migrateDatabase(ownerUrl)).rejects.toThrow(
        'Migration history',
      );
      expect(await history()).toEqual(before);
      return;
    }
    if (branch !== 'navigation')
      expect(before[22].hash).toBe(
        '770866365453ad8b71fc34766f6683cc32628a167b600147df0210eb3c0a53ee',
      );
    if (branch === 'weekly')
      expect(before[23].hash).toBe(
        '9e35e1b87de18c38e3b62bdc4bf39aa50b390e391267281fd529b4723d9ebbe9',
      );
    const groups = createGroupStore(database.pool);
    const actor = (
      await database.pool.query(
        "SELECT kompass.provision_identity('fixture','merged','merged@example.test',true,'Alex') AS id",
      )
    ).rows[0].id;
    const group = await groups.create(actor, 'Familjen');
    const w = (await groups.detail(actor, group))!.workspaceId;
    const week = '2026-12-28';
    const weekly = createWeeklyStore(database.pool),
      shop = createShoppingStore(database.pool);
    const plan = await weekly.save(actor, w, week, {
      expectedVersion: 0,
      focus: 'Bevara',
      reflection: '',
      recovery: '',
      priorities: [],
    });
    if (branch !== 'navigation')
      await shop.save(actor, w, week, {
        action: 'assign',
        requestId: randomUUID(),
        plannedDate: week,
        assigneeId: actor,
        expectedVersion: null,
      });
    if (branch === 'weekly')
      await weekly.guide(actor, w, week, {
        step: 'checkin',
        expectedVersion: 0,
      });
    await migrateDatabase(ownerUrl);
    await migrateDatabase(ownerUrl);
    const after = await history();
    expect(after.slice(0, before.length)).toEqual(before);
    expect(after).toHaveLength(journal.entries.length);
    expect(new Set(after.map((row) => row.hash)).size).toBe(after.length);
    expect(
      (
        await database.pool.query(
          "SELECT to_regclass('kompass.exercise_sessions') AS table_name",
        )
      ).rows[0].table_name,
    ).toBe('kompass.exercise_sessions');
    const read = await weekly.read(actor, w, week);
    expect(read.plan).toEqual(plan);
    expect(read.guide).toEqual(
      branch === 'weekly' ? { step: 'checkin', version: 1 } : null,
    );
    expect((await shop.list(actor, w, week)).task?.assigneeId).toBe(
      branch === 'navigation' ? undefined : actor,
    );
  },
);
