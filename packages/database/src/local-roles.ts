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
  return localDatabaseUrl(env.MIGRATION_DATABASE_URL ?? '');
}
export function localDatabaseUrl(value: string) {
  const url = new URL(value);
  if (
    !['postgres:', 'postgresql:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.search !== '' ||
    url.hash !== ''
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
  await assertWorkerPrivileges(pool);
}

// Flags alone do not describe an existing role. Refuse unexpected effective
// application grants and ownership; never repair credentials or revoke access.
export async function assertWorkerPrivileges(pool: pg.Pool) {
  const result = await pool.query(`
    WITH worker AS (SELECT oid FROM pg_roles WHERE rolname='kompass_worker'),
    namespaces AS (SELECT oid FROM pg_namespace WHERE nspname !~ '^pg_' AND nspname <> 'information_schema')
    SELECT NOT (
      EXISTS (SELECT 1 FROM pg_database,worker WHERE datdba=worker.oid) OR
      has_database_privilege('kompass_worker',current_database(),'CREATE') OR
      EXISTS (SELECT 1 FROM pg_namespace n,worker WHERE n.oid IN (SELECT oid FROM namespaces)
        AND (n.nspowner=worker.oid OR has_schema_privilege('kompass_worker',n.oid,'CREATE'))) OR
      EXISTS (SELECT 1 FROM pg_class c,worker WHERE c.relnamespace IN (SELECT oid FROM namespaces) AND c.relowner=worker.oid) OR
      EXISTS (SELECT 1 FROM pg_type t,worker WHERE t.typnamespace IN (SELECT oid FROM namespaces) AND t.typowner=worker.oid) OR
      EXISTS (SELECT 1 FROM pg_proc p,worker WHERE p.pronamespace IN (SELECT oid FROM namespaces) AND p.proowner=worker.oid) OR
      EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname IN ('kompass','drizzle') AND c.relkind IN ('r','p','v','m','f')
        AND (has_table_privilege('kompass_worker',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          OR has_any_column_privilege('kompass_worker',c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))) OR
      EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname IN ('kompass','drizzle') AND c.relkind='S'
          AND CASE WHEN c.relkind='S' THEN has_sequence_privilege('kompass_worker',c.oid,'USAGE,SELECT,UPDATE') ELSE false END) OR
      EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.oid IN (SELECT oid FROM namespaces) AND (n.nspname IN ('kompass','drizzle') OR p.prosecdef)
        AND p.prorettype <> 'trigger'::regtype
        AND has_function_privilege('kompass_worker',p.oid,'EXECUTE')
        AND NOT (n.nspname='kompass' AND (
          (p.proname='due_reminder_ids' AND oidvectortypes(p.proargtypes)='integer') OR
          (p.proname='deliver_reminder' AND oidvectortypes(p.proargtypes)='uuid') OR
          (p.proname='push_targets' AND oidvectortypes(p.proargtypes)='uuid') OR
          (p.proname='forget_push_endpoint' AND oidvectortypes(p.proargtypes)='text'))))
    ) AS safe`);
  if (result.rows[0]?.safe !== true) throw new Error('UNSAFE_DATABASE_ROLE');
}
