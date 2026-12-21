import pg from 'pg';
import { existsSync } from 'node:fs';
import { localRoleOptions, ensureLocalRoles } from './local-roles';
if (existsSync('.env')) process.loadEnvFile('.env');
let pool: pg.Pool | undefined;
try {
  pool = new pg.Pool({
    connectionString: localRoleOptions(process.env),
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
  });
  await ensureLocalRoles(pool);
  console.info('Local database roles verified');
} catch {
  console.error('Local database role setup failed');
  process.exitCode = 1;
} finally {
  await pool?.end();
}
