import { defineConfig } from 'tsup';
export default defineConfig({
  entry: ['apps/api/src/server.ts'],
  format: ['esm'],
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
