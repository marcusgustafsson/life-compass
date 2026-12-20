import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { overviewSchema, overviewParams } from '@kompass/contracts/overview';
import { createOverviewStore } from '@kompass/database/overview';
export function registerOverviewRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createOverviewStore(pool);
  const response = {
    200: z.toJSONSchema(overviewSchema, { target: 'draft-7' }),
  };
  app.get('/api/overview', { schema: { response } }, async (req) =>
    store.read(actor(req)),
  );
  app.get(
    '/api/overview/:id',
    {
      schema: {
        params: z.toJSONSchema(overviewParams, { target: 'draft-7' }),
        response,
      },
    },
    async (req) => store.read(actor(req), overviewParams.parse(req.params).id),
  );
}
