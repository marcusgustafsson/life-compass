import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { workspaceParams } from '@kompass/contracts/planning';
import { yearParams } from '@kompass/contracts/annual';
import { resourceParams } from '@kompass/contracts/everyday';
import {
  dreamView,
  dreamInput,
  dreamUpdate,
  conversion,
  dream,
  ideas,
  timeline,
} from '@kompass/contracts/direction';
import { createDirectionStore } from '@kompass/database/direction';
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: 'draft-7' });
export function registerDirectionRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createDirectionStore(pool),
    root = '/api/workspaces/:id',
    path = root + '/dreams';
  const params = json(workspaceParams),
    response = { 200: json(dream) };
  app.get(
    path,
    { schema: { params, response: { 200: json(dreamView) } } },
    (req) => store.list(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/annual-ideas',
    { schema: { params, response: { 200: json(ideas) } } },
    (req) => store.ideas(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/history/:year',
    { schema: { params: json(yearParams), response: { 200: json(timeline) } } },
    (req) => {
      const p = yearParams.parse(req.params);
      return store.history(actor(req), p.id, Number(p.year));
    },
  );
  app.post(
    path,
    { schema: { params, body: json(dreamInput), response } },
    (req) =>
      store.save(
        actor(req),
        workspaceParams.parse(req.params).id,
        dreamInput.parse(req.body),
      ),
  );
  app.post(
    path + '/:resourceId/edit',
    {
      schema: {
        params: json(resourceParams),
        body: json(dreamUpdate),
        response,
      },
    },
    (req) => {
      const p = resourceParams.parse(req.params);
      return store.save(actor(req), p.id, {
        ...dreamUpdate.parse(req.body),
        id: p.resourceId,
      });
    },
  );
  app.post(
    path + '/:resourceId/goal',
    {
      schema: {
        params: json(resourceParams),
        body: json(conversion),
        response,
      },
    },
    (req) => {
      const p = resourceParams.parse(req.params);
      return store.convert(
        actor(req),
        p.id,
        p.resourceId,
        conversion.parse(req.body).expectedVersion,
      );
    },
  );
}
