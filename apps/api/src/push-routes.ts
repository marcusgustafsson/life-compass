import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  pushConfig,
  pushResult,
  pushSubscriptionInput,
} from '@kompass/contracts/push';
import { createPushStore } from '@kompass/database/push';
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
export function registerPushRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
  publicKey: string | undefined,
) {
  const store = createPushStore(pool);
  app.get(
    '/api/push',
    { schema: { response: { 200: json(pushConfig) } } },
    (req) => {
      actor(req);
      return { publicKey: publicKey ?? null };
    },
  );
  for (const [method, change] of [
    ['POST', store.register],
    ['DELETE', store.remove],
  ] as const)
    app.route({
      method,
      url: '/api/push/subscriptions',
      preValidation: async (req) => {
        pushSubscriptionInput.parse(req.body);
      },
      schema: {
        body: json(pushSubscriptionInput),
        response: { 200: json(pushResult) },
      },
      handler: async (req) => {
        await change(
          actor(req),
          pushSubscriptionInput.parse(req.body).endpoint,
        );
        return {};
      },
    });
}
