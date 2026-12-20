import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { test as base } from '@playwright/test';
import { preview } from 'vite';
import { createServer } from 'node:net';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { migrateDatabase } from '../packages/database/src/migrate';
async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No port');
  const port = address.port;
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}
export const test = base.extend<{
  system: { url: string; setAvailable: (available: boolean) => Promise<void> };
}>({
  // Playwright requires an object-destructured fixture dependency list.
  // eslint-disable-next-line no-empty-pattern
  system: async ({}, use) => {
    const url = process.env.TEST_DATABASE_URL;
    if (!url) throw new Error('TEST_DATABASE_URL is required');
    const admin = new pg.Pool({ connectionString: url });
    const name = 'kompass_e2e_' + randomUUID().replaceAll('-', '');
    await admin.query(`CREATE DATABASE "${name}"`);
    const owner = new URL(url);
    owner.pathname = '/' + name;
    const control = new pg.Pool({ connectionString: owner.toString() });
    let api: ChildProcess | undefined;
    let web: Awaited<ReturnType<typeof preview>> | undefined;
    try {
      await migrateDatabase(owner.toString());
      const apiPort = await freePort();
      const port = await freePort();
      const runtime = new URL(owner);
      runtime.username = 'kompass_app';
      runtime.password = 'local_app_only';
      api = spawn(process.execPath, ['apps/api/dist/server.js'], {
        env: {
          ...process.env,
          DATABASE_URL: runtime.toString(),
          PORT: String(apiPort),
          NODE_ENV: 'test',
          AUTH_MODE: 'development',
          PUBLIC_ORIGIN: `http://127.0.0.1:${port}`,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('API startup timed out')),
          10000,
        );
        api!.once('error', (error) => {
          clearTimeout(timeout);
          reject(error);
        });
        api!.once('exit', () => {
          clearTimeout(timeout);
          reject(new Error('API exited before startup'));
        });
        api!.stdout!.on('data', (data: Buffer) => {
          if (data.toString().includes('Kompass API listening')) {
            clearTimeout(timeout);
            resolve();
          }
        });
        api!.stderr!.on('data', (data: Buffer) => process.stderr.write(data));
      });
      web = await preview({
        configFile: false,
        root: 'apps/web',
        preview: {
          host: '127.0.0.1',
          port,
          strictPort: true,
          proxy: Object.fromEntries(
            ['/health', '/api', '/auth'].map((path) => [
              path,
              `http://127.0.0.1:${apiPort}`,
            ]),
          ),
        },
      });
      await use({
        url: `http://127.0.0.1:${port}`,
        setAvailable: async (available) => {
          await control.query(
            available
              ? 'GRANT SELECT ON drizzle.__drizzle_migrations TO kompass_app'
              : 'REVOKE SELECT ON drizzle.__drizzle_migrations FROM kompass_app',
          );
        },
      });
    } finally {
      // Vite also closes browser preconnections and runs preview cleanup hooks.
      if (web) await web.close();
      if (api && api.exitCode === null) {
        const exited = once(api, 'exit');
        api.kill('SIGTERM');
        await exited;
      }
      await control.end();
      await admin.query(`DROP DATABASE "${name}"`);
      await admin.end();
    }
  },
});
export { expect } from '@playwright/test';
