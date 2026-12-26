import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { resolve } from 'node:path';
import { migrateDatabase } from '../../packages/database/src/migrate';
import { inspect, assertPreserved } from './guard';

const run = promisify(execFile);
const docker = async (...args: string[]) =>
  (await run('docker', args, { timeout: 120_000 })).stdout.trim();
const instance = 'kompass-beta-local';
const owner = 'kompass_owner';
const name = 'household';

export async function backup(id = instance) {
  const file =
    'beta-' +
    new Date().toISOString().replaceAll(':', '-') +
    '-' +
    randomUUID() +
    '.dump';
  await docker(
    'exec',
    id,
    'sh',
    '-ec',
    `
    umask 077
    pg_dump -Fc -U kompass_owner -d household --exclude-table-data=kompass.auth_sessions -f "/backups/$1.partial"
    pg_restore --list "/backups/$1.partial" >/dev/null
    mv "/backups/$1.partial" "/backups/$1"
  `,
    'sh',
    file,
  );
  return file;
}

export async function startDatabase(persistent: boolean) {
  const id = await docker(
    'run',
    '--rm',
    '--pull=never',
    '-d',
    ...(persistent
      ? [
          '--name',
          instance,
          '-v',
          'kompass-beta-pg17:/var/lib/postgresql/data',
          '-v',
          'kompass-beta-backups:/backups',
        ]
      : ['--tmpfs', '/backups']),
    '-p',
    '127.0.0.1::5432',
    '-e',
    'POSTGRES_USER=' + owner,
    '-e',
    'POSTGRES_DB=' + name,
    '-e',
    'POSTGRES_PASSWORD=local_owner_only',
    '--mount',
    'type=bind,source=' +
      resolve('packages/database/local-init.sql') +
      ',target=/docker-entrypoint-initdb.d/roles.sql,readonly',
    'postgres:17.7-alpine',
  );
  const stop = () => docker('stop', id);
  const exec = (...args: string[]) => docker('exec', id, ...args);
  try {
    const port = (await docker('port', id, '5432/tcp')).match(
      /^127\.0\.0\.1:(\d+)$/,
    )?.[1];
    if (!port) throw new Error('Loopback required');
    const url = (database: string, app = false) =>
      'postgres://' +
      (app ? 'kompass_app:local_app_only' : 'kompass_owner:local_owner_only') +
      '@127.0.0.1:' +
      port +
      '/' +
      database;
    const sql = (database: string, statement: string) =>
      exec(
        'psql',
        '-U',
        owner,
        '-d',
        database,
        '-Atq',
        '-v',
        'ON_ERROR_STOP=1',
        '-c',
        statement,
      );
    for (let i = 0; ; i++) {
      try {
        await exec(
          'pg_isready',
          '-q',
          '-h',
          '127.0.0.1',
          '-U',
          owner,
          '-d',
          name,
        );
        break;
      } catch {
        if (i >= 60) throw new Error('Database unavailable');
        await delay(500);
      }
    }
    async function upgrade(verify?: (runtime: string) => Promise<void>) {
      const original = await inspect(url(name));
      if (!Object.keys(original).length) throw new Error('Missing beta schema');
      const file = await backup(id);
      console.log('Backup', file);
      const copy = 'check_' + randomUUID().replaceAll('-', '');
      await exec('createdb', '-U', owner, copy);
      try {
        await exec(
          'pg_restore',
          '-U',
          owner,
          '--exit-on-error',
          '-d',
          copy,
          '/backups/' + file,
        );
        if (
          (await sql(copy, 'SELECT count(*) FROM kompass.auth_sessions')) !==
          '0'
        )
          throw new Error('Sessions must not survive recovery');
        assertPreserved(original, await inspect(url(copy), original));
        await migrateDatabase(url(copy));
        assertPreserved(original, await inspect(url(copy), original));
        if (verify) {
          await verify(url(copy, true));
          assertPreserved(original, await inspect(url(copy), original));
        }
      } finally {
        await exec('dropdb', '-U', owner, copy);
      }
      // Never advance the local installation until the restored copy passed.
      assertPreserved(original, await inspect(url(name), original));
      await migrateDatabase(url(name));
      assertPreserved(original, await inspect(url(name), original));
      console.log(
        'Verified existing data in',
        Object.keys(original).length,
        'tables',
      );
    }
    return {
      stop,
      upgrade,
      ownerUrl: url(name),
      runtime: url(name, true),
      isNew: async () =>
        (await sql(name, "SELECT to_regnamespace('kompass') IS NULL")) === 't',
      backup: () => backup(id),
    };
  } catch (error) {
    await stop();
    throw error;
  }
}
