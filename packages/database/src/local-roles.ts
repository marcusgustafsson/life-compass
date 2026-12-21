import type pg from 'pg';
import { readFile } from 'node:fs/promises';
type Env = Record<string, string | undefined>;
export const roleQuery = `SELECT rolname,rolsuper,rolcreatedb,rolcreaterole,rolinherit,rolbypassrls,rolreplication,rolcanlogin,(SELECT count(*)::integer FROM pg_auth_members WHERE member=r.oid) AS memberships FROM pg_roles r WHERE rolname=$1`;
export function validateLocalRole(
  row: Record<string, unknown> | undefined,
  name: string,
) {
  if (
    !row ||
    row.rolname !== name ||
    row.rolcanlogin !== true ||
    row.memberships !== 0 ||
    [
      'rolsuper',
      'rolcreatedb',
      'rolcreaterole',
      'rolinherit',
      'rolbypassrls',
      'rolreplication',
    ].some((key) => row[key] !== false)
  )
    throw new Error('UNSAFE_DATABASE_ROLE');
}
export function localRoleOptions(env: Env) {
  if (!['development', 'test'].includes(env.NODE_ENV ?? ''))
    throw new Error('LOCAL_MODE_REQUIRED');
  const url = new URL(env.MIGRATION_DATABASE_URL ?? '');
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  )
    throw new Error('LOCAL_DATABASE_REQUIRED');
  return url.toString();
}
export async function ensureLocalRoles(pool: pg.Pool) {
  const definitions = await readFile(
    new URL('../local-init.sql', import.meta.url),
    'utf8',
  );
  for (const name of ['kompass_app', 'kompass_worker']) {
    const row = (await pool.query(roleQuery, [name])).rows[0];
    if (row) validateLocalRole(row, name);
    else {
      const statement = definitions
        .split('\n')
        .find((line) => line.startsWith('CREATE ROLE ' + name + ' '));
      if (!statement) throw new Error('MISSING_LOCAL_ROLE_DEFINITION');
      await pool.query(statement);
    }
  }
}
