import { migrateDatabase } from './migrate';
import { existsSync } from 'node:fs';
if (existsSync('.env')) process.loadEnvFile('.env');
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error('MIGRATION_DATABASE_URL is required');
try {
  await migrateDatabase(url);
  console.info('Database migrations applied');
} catch {
  console.error('Database migration failed');
  process.exitCode = 1;
}
