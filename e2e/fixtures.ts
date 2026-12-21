import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { test as base } from '@playwright/test';
import { reservePort, startPreview } from './preview-server';
import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { migrateDatabase } from '../packages/database/src/migrate';
import { runReminderBatch } from '../packages/database/src/reminder-worker';
export const test = base.extend<{
  system: {
    url: string;
    setAvailable: (available: boolean) => Promise<void>;
    deliverReminders: (workspace: string, fail?: boolean) => Promise<void>;
    seedReminderHistory: (workspace: string, user: string) => Promise<void>;
    seedFinanceHistory: (workspace: string, user: string) => Promise<void>;
    seedFinancePlanning: (
      workspace: string,
      kind: 'savings' | 'expenses',
    ) => Promise<void>;
    seedScenarioCapacity: (workspace: string) => Promise<void>;
    seedFinanceCapacity: (workspace: string) => Promise<void>;
  };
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
    let web: Awaited<ReturnType<typeof startPreview>>['server'] | undefined;
    let reservation: Awaited<ReturnType<typeof reservePort>> | undefined;
    try {
      await migrateDatabase(owner.toString());
      // Hold the API port while the preview binds its own actual socket.
      // Probing and releasing a preview port before API startup races with
      // unrelated connections that may claim the same ephemeral port.
      reservation = await reservePort();
      const apiPort = reservation.port;
      const started = await startPreview(apiPort);
      web = started.server;
      const origin = started.origin;
      const runtime = new URL(owner);
      runtime.username = 'kompass_app';
      runtime.password = 'local_app_only';
      await reservation.release();
      reservation = undefined;
      api = spawn(process.execPath, ['apps/api/dist/server.js'], {
        env: {
          ...process.env,
          DATABASE_URL: runtime.toString(),
          PORT: String(apiPort),
          NODE_ENV: 'test',
          AUTH_MODE: 'development',
          PUBLIC_ORIGIN: origin,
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
      await use({
        url: origin,
        deliverReminders: async (workspace, fail = false) => {
          await control.query(
            "UPDATE kompass.reminders SET due_at=date_trunc('minute',clock_timestamp()-interval '1 minute'),local_start=(date_trunc('minute',clock_timestamp()-interval '1 minute') AT TIME ZONE 'UTC')+source_offset::interval,next_attempt_at=clock_timestamp()-interval '1 second' WHERE workspace_id=$1 AND state IN('pending','retry')",
            [workspace],
          );
          const workerUrl = new URL(owner);
          workerUrl.username = 'kompass_worker';
          workerUrl.password = 'local_worker_only';
          const worker = new pg.Pool({
            connectionString: workerUrl.toString(),
            connectionTimeoutMillis: 3000,
            statement_timeout: 5000,
            lock_timeout: 2000,
          });
          try {
            if (fail)
              await control.query(
                "CREATE FUNCTION kompass.fixture_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.state='delivered' THEN RAISE EXCEPTION 'fixture failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fixture_fail BEFORE UPDATE ON kompass.reminders FOR EACH ROW EXECUTE FUNCTION kompass.fixture_fail()",
              );
            for (let attempt = 0; attempt < (fail ? 5 : 1); attempt++) {
              await runReminderBatch(worker);
              if (fail)
                await control.query(
                  "UPDATE kompass.reminders SET next_attempt_at=clock_timestamp()-interval '1 second' WHERE workspace_id=$1 AND state='retry'",
                  [workspace],
                );
            }
          } finally {
            if (fail)
              await control.query(
                'DROP TRIGGER fixture_fail ON kompass.reminders;DROP FUNCTION kompass.fixture_fail()',
              );
            await worker.end();
          }
        },
        seedReminderHistory: async (workspace, user) => {
          await control.query(
            `WITH r AS (INSERT INTO kompass.reminders(id,workspace_id,user_id,title,local_start,time_zone,disambiguation,due_at,source_offset,state,initial_payload)
            SELECT gen_random_uuid(),$1,$2,'Sparad påminnelse '||n,'2026-01-01T10:00'::timestamp,'UTC','reject','2026-01-01T10:00Z'::timestamptz,'+00:00','delivered','{}'::jsonb FROM generate_series(1,51)n RETURNING *)
            INSERT INTO kompass.reminder_deliveries(workspace_id,user_id,reminder_id,title,due_at,local_start,time_zone,source_offset,delivered_at)
            SELECT workspace_id,user_id,id,title,due_at,local_start,time_zone,source_offset,'2026-01-01T10:00Z' FROM r`,
            [workspace, user],
          );
        },
        seedFinancePlanning: async (workspace, kind) => {
          const table =
            kind === 'savings' ? 'savings_plans' : 'planned_expenses';
          await control.query(
            `INSERT INTO kompass.${table}(id,workspace_id,title,note,currency,amount,archived,initial_payload,${kind === 'savings' ? 'start_month,paused' : 'due_date,completed'}) SELECT gen_random_uuid(),$1,'Fixture '||n,'','SEK',n,n>99,'{}'::jsonb,${kind === 'savings' ? "'2027-01',true" : "'2027-01-01',true"} FROM generate_series(1,150)n`,
            [workspace],
          );
        },
        seedScenarioCapacity: async (workspace) => {
          await control.query(
            `INSERT INTO kompass.capital_scenarios(id,workspace_id,title,note,currency,start_amount,monthly_amount,years,rate_a,rate_b,inflation,initial_payload,archived,created_at)
            SELECT gen_random_uuid(),$1,'Fixture '||n,'','SEK',100,10,10,200,500,200,'{}'::jsonb,n>99,'2026-01-01' FROM generate_series(1,154)n`,
            [workspace],
          );
        },
        seedFinanceCapacity: async (workspace) => {
          await control.query(
            `INSERT INTO kompass.finance_accounts(id,workspace_id,kind,title,note,currency,amount,archived,initial_payload) SELECT gen_random_uuid(),$1,'asset','Kapacitet '||n,'','SEK',n,n=100,'{}'::jsonb FROM generate_series(1,100)n`,
            [workspace],
          );
        },
        seedFinanceHistory: async (workspace, user) => {
          await control.query(
            `INSERT INTO kompass.finance_accounts(id,workspace_id,kind,title,note,currency,amount,archived,initial_payload) SELECT gen_random_uuid(),$1,'asset','Arkiverad post '||n,'','SEK',n,true,'{}'::jsonb FROM generate_series(1,51)n`,
            [workspace],
          );
          await control.query(
            `INSERT INTO kompass.finance_snapshots(workspace_id,as_of,revision,schema_version,author_id,recorded_name,snapshot,recorded_at) SELECT $1,'2026-01-01',n,1,$2,'Fiktiv person','{"asOf":"2026-01-01","note":"Fiktiv historik","timeZone":"UTC","accounts":[],"totals":[]}'::jsonb,'2026-01-01T10:00Z' FROM generate_series(1,51)n`,
            [workspace, user],
          );
        },
        setAvailable: async (available) => {
          await control.query(
            available
              ? 'GRANT SELECT ON drizzle.__drizzle_migrations TO kompass_app'
              : 'REVOKE SELECT ON drizzle.__drizzle_migrations FROM kompass_app',
          );
        },
      });
    } finally {
      if (reservation) await reservation.release();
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
