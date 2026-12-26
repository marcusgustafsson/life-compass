import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import { buildApp } from '../../apps/api/src/app';
import { createDatabase } from '../../packages/database/src/probe';
import { createGroupStore } from '../../packages/database/src/groups';

export type App = ReturnType<typeof buildApp>;

export async function openApp(runtime: string, origin: string) {
  const database = createDatabase(runtime);
  try {
    await database.probe();
    const app = buildApp({
      probe: database.probe,
      accounts: {
        pool: database.pool,
        config: {
          mode: 'development',
          secret: randomBytes(48).toString('base64url'),
          origin,
        },
      },
    });
    app.addHook('onClose', () => database.close());
    return { app, pool: database.pool };
  } catch (error) {
    await database.close();
    throw error;
  }
}

// Only called on a fresh installation. Never re-enrol a removed member.
export async function household(pool: pg.Pool) {
  const store = createGroupStore(pool);
  async function create(displayName: string) {
    const email = displayName.toLowerCase() + '@beta.test';
    const id = await store.provision({
      issuer: 'kompass-development',
      subject: email,
      email,
      emailVerified: true,
      displayName,
    });
    await store.onboard(id, null);
    return { id, email };
  }
  const alex = await create('Alex'),
    sam = await create('Sam');
  const group = await store.create(alex.id, 'Hemma');
  const token = randomBytes(32).toString('hex');
  await store.createInvitation(alex.id, group, sam.email, token);
  await store.acceptInvitation(sam.id, token);
  const detail = await store.detail(alex.id, group);
  if (!detail) throw new Error('Household setup failed');
  return detail.workspaceId;
}
