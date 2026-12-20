import { randomUUID, createHash } from 'node:crypto';
import pg from 'pg';
import { beforeEach, afterEach, afterAll, it, expect } from 'vitest';
import { migrateDatabase } from './migrate';
import { createGroupStore, withActor } from './groups';
const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error('Dedicated TEST_DATABASE_URL required');
const admin = new pg.Pool({ connectionString: base });
let name: string;
let migrationRole: string;
let owner: pg.Pool;
let runtime: pg.Pool;
const hash = (value: string) =>
  createHash('sha256').update(value).digest('hex');
beforeEach(async () => {
  name = 'kompass_groups_' + randomUUID().replaceAll('-', '');
  migrationRole = 'kompass_migrate_' + randomUUID().replaceAll('-', '');
  await admin.query(
    `CREATE ROLE "${migrationRole}" LOGIN PASSWORD 'local_migration_only' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE`,
  );
  await admin.query(`CREATE DATABASE "${name}" OWNER "${migrationRole}"`);
  const url = new URL(base);
  url.pathname = '/' + name;
  url.username = migrationRole;
  url.password = 'local_migration_only';
  owner = new pg.Pool({ connectionString: url.toString() });
  await migrateDatabase(url.toString());
  url.username = 'kompass_app';
  url.password = 'local_app_only';
  runtime = new pg.Pool({ connectionString: url.toString(), max: 1 });
});
afterEach(async () => {
  await runtime.end();
  await owner.end();
  await admin.query(`DROP DATABASE "${name}"`);
  await admin.query(`DROP ROLE "${migrationRole}"`);
});
afterAll(() => admin.end());
async function user(email: string, verified = true, subject = email) {
  return createGroupStore(runtime).provision({
    issuer: 'test-issuer',
    subject,
    email,
    emailVerified: verified,
    displayName: email.split('@')[0]!,
  });
}
async function asActor<T>(
  actor: string,
  action: (client: pg.PoolClient) => Promise<T>,
) {
  return withActor(runtime, actor, action);
}
async function group(actor: string, label = 'Vännerna') {
  return createGroupStore(runtime).create(actor, label);
}
async function invite(
  actor: string,
  groupId: string,
  email: string,
  token = randomUUID(),
) {
  const id = await createGroupStore(runtime).createInvitation(
    actor,
    groupId,
    email,
    hash(token),
  );
  return { id, token };
}
async function accept(actor: string, token: string) {
  return createGroupStore(runtime).acceptInvitation(actor, hash(token));
}
it('provisions one private workspace per issuer/subject and never merges by email', async () => {
  const a = await user('alex@example.test');
  expect(await user('alex@example.test')).toBe(a);
  const other = await user('alex@example.test', true, 'another-subject');
  expect(other).not.toBe(a);
  expect(
    (await asActor(a, (c) => c.query('SELECT * FROM kompass.workspaces'))).rows,
  ).toMatchObject([{ kind: 'personal', owner_id: a }]);
  expect(
    (
      await asActor(other, (c) => c.query('SELECT * FROM kompass.users'))
    ).rows.map((r) => r.id),
  ).toEqual([other]);
  expect(
    (await runtime.query('SELECT * FROM kompass.workspaces')).rowCount,
  ).toBe(0);
});
it('creates a group atomically and exposes only authorized workspaces and member display names', async () => {
  const a = await user('alex@example.test');
  const b = await user('bea@example.test');
  const g = await group(a);
  expect(
    (await asActor(b, (c) => c.query('SELECT * FROM kompass.groups'))).rowCount,
  ).toBe(0);
  const { token } = await invite(a, g, 'bea@example.test');
  expect(await accept(b, token)).toBe(g);
  const spaces = (
    await asActor(b, (c) =>
      c.query('SELECT kind,owner_id,group_id FROM kompass.workspaces'),
    )
  ).rows;
  expect(spaces).toHaveLength(2);
  expect(spaces.find((r) => r.kind === 'personal')?.owner_id).toBe(b);
  expect(spaces.find((r) => r.kind === 'group')?.group_id).toBe(g);
  const members = (
    await asActor(b, (c) =>
      c.query('SELECT * FROM kompass.group_member_names($1)', [g]),
    )
  ).rows;
  expect(members).toHaveLength(2);
  expect(members.map((r) => r.role).sort()).toEqual(['member', 'owner']);
  expect(members.every((r) => !('email' in r))).toBe(true);
  expect(
    (await asActor(b, (c) => c.query('SELECT * FROM kompass.invitations')))
      .rowCount,
  ).toBe(0);
  expect(
    (await asActor(b, (c) => c.query('SELECT id FROM kompass.users'))).rows,
  ).toEqual([{ id: b }]);
});
it('requires a verified matching recipient and denies guessed, expired, revoked and replayed links', async () => {
  const a = await user('alex@example.test');
  const b = await user('bea@example.test');
  const outsider = await user('cy@example.test');
  const unverified = await user('bea@example.test', false, 'unverified');
  const g = await group(a);
  const first = await invite(a, g, 'bea@example.test');
  await expect(accept(outsider, first.token)).rejects.toThrow(
    'INVALID_INVITATION',
  );
  await expect(accept(unverified, first.token)).rejects.toThrow(
    'INVALID_INVITATION',
  );
  await expect(accept(b, randomUUID())).rejects.toThrow('INVALID_INVITATION');
  const expired = await invite(a, g, 'bea@example.test');
  await owner.query(
    "UPDATE kompass.invitations SET expires_at=now()-interval '1 second' WHERE id=$1",
    [expired.id],
  );
  await expect(accept(b, expired.token)).rejects.toThrow('INVALID_INVITATION');
  const revoked = await invite(a, g, 'bea@example.test');
  await asActor(a, (c) =>
    c.query('SELECT kompass.revoke_invitation($1,$2)', [g, revoked.id]),
  );
  await expect(accept(b, revoked.token)).rejects.toThrow('INVALID_INVITATION');
  await accept(b, first.token);
  await expect(accept(b, first.token)).rejects.toThrow('INVALID_INVITATION');
});
it('allows only owners to invite, revoke and remove others; transfer preserves an owner member', async () => {
  const a = await user('alex@example.test');
  const b = await user('bea@example.test');
  const c = await user('cy@example.test');
  const g = await group(a);
  const invitation = await invite(a, g, 'bea@example.test');
  await accept(b, invitation.token);
  await expect(invite(b, g, 'cy@example.test')).rejects.toThrow('NOT_FOUND');
  await expect(
    asActor(c, (db) =>
      db.query('SELECT kompass.remove_group_member($1,$2)', [g, b]),
    ),
  ).rejects.toThrow('NOT_FOUND');
  await expect(
    asActor(a, (db) =>
      db.query('SELECT kompass.remove_group_member($1,$2)', [g, a]),
    ),
  ).rejects.toThrow('OWNER_REQUIRED');
  await expect(
    asActor(a, (db) =>
      db.query('SELECT kompass.transfer_group($1,$2)', [g, c]),
    ),
  ).rejects.toThrow('NOT_FOUND');
  await asActor(a, (db) =>
    db.query('SELECT kompass.transfer_group($1,$2)', [g, b]),
  );
  await asActor(a, (db) =>
    db.query('SELECT kompass.remove_group_member($1,$2)', [g, a]),
  );
  expect(
    (await asActor(a, (db) => db.query('SELECT * FROM kompass.groups')))
      .rowCount,
  ).toBe(0);
  expect(
    (await asActor(b, (db) => db.query('SELECT owner_id FROM kompass.groups')))
      .rows,
  ).toEqual([{ owner_id: b }]);
});
it('revocation immediately removes access and runtime cannot mutate authorization tables directly', async () => {
  const a = await user('alex@example.test');
  const b = await user('bea@example.test');
  const g = await group(a);
  const invitation = await invite(a, g, 'bea@example.test');
  await accept(b, invitation.token);
  await asActor(a, (c) =>
    c.query('SELECT kompass.remove_group_member($1,$2)', [g, b]),
  );
  expect(
    (await asActor(b, (c) => c.query('SELECT * FROM kompass.group_members')))
      .rowCount,
  ).toBe(0);
  await expect(
    asActor(b, (c) =>
      c.query('SELECT * FROM kompass.group_member_names($1)', [g]),
    ),
  ).rejects.toThrow('NOT_FOUND');
  await expect(
    asActor(b, (c) =>
      c.query(
        'INSERT INTO kompass.group_members(group_id,user_id) VALUES($1,$2)',
        [g, b],
      ),
    ),
  ).rejects.toThrow();
  await expect(
    asActor(b, (c) =>
      c.query('UPDATE kompass.groups SET owner_id=$1 WHERE id=$2', [b, g]),
    ),
  ).rejects.toThrow();
  await expect(
    asActor(a, async (c) => {
      await c.query('SELECT * FROM kompass.groups');
      throw new Error('rollback');
    }),
  ).rejects.toThrow('rollback');
  expect((await runtime.query('SELECT * FROM kompass.groups')).rowCount).toBe(
    0,
  );
});
it('consumes an invitation once under concurrent attempts', async () => {
  const a = await user('alex@example.test');
  const b = await user('bea@example.test');
  const g = await group(a);
  const invitation = await invite(a, g, 'bea@example.test');
  const url = runtime.options.connectionString!;
  const second = new pg.Pool({ connectionString: url });
  const other = await second.connect();
  try {
    const one = accept(b, invitation.token);
    const two = (async () => {
      await other.query('BEGIN');
      await other.query("SELECT set_config('kompass.user_id',$1,true)", [b]);
      try {
        await other.query('SELECT kompass.accept_invitation($1)', [
          hash(invitation.token),
        ]);
        await other.query('COMMIT');
      } catch (error) {
        await other.query('ROLLBACK');
        throw error;
      }
    })();
    const results = await Promise.allSettled([one, two]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect(
      (
        await owner.query(
          'SELECT * FROM kompass.group_members WHERE group_id=$1 AND user_id=$2',
          [g, b],
        )
      ).rowCount,
    ).toBe(1);
  } finally {
    other.release();
    await second.end();
  }
});
it('denies a former verified email after a later identity update', async () => {
  const a = await user('alex@example.test');
  const b = await user('bea@example.test');
  const g = await group(a);
  const invitation = await invite(a, g, 'bea@example.test');
  expect(await user('new@example.test', true, 'bea@example.test')).toBe(b);
  await expect(accept(b, invitation.token)).rejects.toThrow(
    'INVALID_INVITATION',
  );
});
it('rechecks revocation after waiting for the group lock', async () => {
  const a = await user('alex@example.test');
  const b = await user('bea@example.test');
  const g = await group(a);
  const invitation = await invite(a, g, 'bea@example.test');
  const blocker = await owner.connect();
  await blocker.query('BEGIN');
  await blocker.query('SELECT id FROM kompass.groups WHERE id=$1 FOR UPDATE', [
    g,
  ]);
  const result = accept(b, invitation.token).then(
    () => null,
    (error) => error as Error,
  );
  try {
    await expect
      .poll(async () =>
        Number(
          (
            await admin.query(
              "SELECT count(*) FROM pg_stat_activity WHERE datname=$1 AND wait_event_type='Lock'",
              [name],
            )
          ).rows[0].count,
        ),
      )
      .toBeGreaterThan(0);
    await blocker.query(
      "UPDATE kompass.invitations SET status='revoked' WHERE id=$1",
      [invitation.id],
    );
    await blocker.query('COMMIT');
  } finally {
    await blocker.query('ROLLBACK');
    blocker.release();
  }
  expect(await result).toMatchObject({ message: 'INVALID_INVITATION' });
  expect(
    (await asActor(b, (c) => c.query('SELECT * FROM kompass.groups'))).rowCount,
  ).toBe(0);
});
it('fails closed for both distinct subjects when a verified email becomes ambiguous', async () => {
  const ownerId = await user('owner@example.test');
  const former = await user('reassigned@example.test', true, 'former-subject');
  const g = await group(ownerId);
  const link = await invite(ownerId, g, 'reassigned@example.test');
  expect(
    (
      await createGroupStore(runtime).previewInvitation(
        former,
        hash(link.token),
      )
    ).groupId,
  ).toBe(g);
  const current = await user(
    'reassigned@example.test',
    true,
    'current-subject',
  );
  for (const id of [former, current]) {
    await expect(
      createGroupStore(runtime).previewInvitation(id, hash(link.token)),
    ).rejects.toThrow('INVALID_INVITATION');
    await expect(accept(id, link.token)).rejects.toThrow('INVALID_INVITATION');
  }
  await user('updated@example.test', true, 'former-subject');
  expect(await accept(current, link.token)).toBe(g);
  expect(await createGroupStore(runtime).list(former)).toEqual([]);
});
