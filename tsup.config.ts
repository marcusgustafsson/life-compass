import { defineConfig } from 'tsup';
export default defineConfig({
  entry: {
    'verify-upgrade': 'infrastructure/host/verify-upgrade.ts',
    reminders: 'infrastructure/host/reminders.ts',
    server: 'apps/api/src/server.ts',
    'migrate-cli': 'packages/database/src/migrate-cli.ts',
  },
  format: ['esm'],
  splitting: false,
  outDir: 'apps/api/dist',
  noExternal: [/^@kompass\//],
  external: [
    'fastify',
    '@fastify/swagger',
    '@fastify/cookie',
    '@fastify/session',
    '@fastify/csrf-protection',
    '@fastify/rate-limit',
    'openid-client',
    'pg',
    'drizzle-orm',
    'drizzle-orm/node-postgres',
    'zod',
  ],
  clean: true,
});
