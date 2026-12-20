import { buildApp } from './app';
import { createDatabase } from '@kompass/database';
import { authConfig } from './identity/config';
const config = authConfig(process.env);
const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is required');
const database = createDatabase(url);
const app = buildApp({
  probe: database.probe,
  accounts: { pool: database.pool, config },
});
app.addHook('onClose', () => database.close());
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    void app.close();
  });
try {
  await app.listen({
    port: Number(process.env.PORT ?? 3001),
    host: '127.0.0.1',
  });
  console.info('Kompass API listening');
} catch {
  console.error('API startup failed');
  await app.close();
  process.exitCode = 1;
}
