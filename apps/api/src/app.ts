import Fastify from 'fastify';
import swagger from '@fastify/swagger';
import { readinessJsonSchema } from '@kompass/contracts';
import { accountRoutes, type AccountsOptions } from './identity/routes';
export type DatabaseProbe = () => Promise<void>;
export function buildApp({
  probe,
  accounts,
}: {
  probe: DatabaseProbe;
  accounts?: AccountsOptions;
}) {
  const app = Fastify({
    logger: false,
    ajv: { customOptions: { coerceTypes: false } },
    trustProxy: accounts?.config.origin.startsWith('https:')
      ? 'loopback'
      : false,
  });
  app.register(swagger, {
    openapi: { info: { title: 'Kompass API', version: '0.1.0' } },
  });
  app.addHook('onRequest', async (_req, reply) => {
    reply.header('Cache-Control', 'no-store');
    reply.header('Referrer-Policy', 'no-referrer');
  });
  if (accounts) app.register(accountRoutes, accounts);
  app.after(() => {
    app.get('/openapi.json', async () => app.swagger());
    app.get('/health/live', async () => ({ status: 'alive' }));
    app.get(
      '/health/ready',
      {
        schema: {
          response: { 200: readinessJsonSchema, 503: readinessJsonSchema },
        },
      },
      async (_req, reply) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            Promise.resolve().then(probe),
            new Promise<never>((_resolve, reject) => {
              timer = setTimeout(
                () => reject(new Error('Probe timeout')),
                2000,
              );
            }),
          ]);
          return { status: 'ready' };
        } catch {
          reply.code(503);
          return { status: 'unavailable' };
        } finally {
          clearTimeout(timer);
        }
      },
    );
  });
  return app;
}
