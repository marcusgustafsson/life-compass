import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  familyCreate,
  familyLink,
  familyEdit,
  familyRemove,
  familySaved,
  familyRemoved,
  familyView,
} from '@kompass/contracts/family';
import { workspaceParams } from '@kompass/contracts/planning';
import { createFamilyStore } from '@kompass/database/family';

const params = workspaceParams.extend({ eventId: z.uuid() });
// Leave unknown keys for strict Zod validation instead of silently stripping them.
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, {
    io: 'input',
    target: 'draft-7',
    override: ({ jsonSchema }) => {
      delete jsonSchema.additionalProperties;
    },
  });
export function registerFamilyRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createFamilyStore(pool),
    root = '/api/workspaces/:id/family';
  app.get(
    root,
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(familyView) },
      },
    },
    (req) => store.read(actor(req), workspaceParams.parse(req.params).id),
  );
  for (const [suffix, body] of [
    ['', familyCreate],
    ['/link', familyLink],
  ] as const) {
    app.post(
      root + suffix,
      {
        schema: {
          params: json(workspaceParams),
          body: json(body),
          response: { 200: json(familySaved) },
        },
      },
      (req) =>
        store.add(
          actor(req),
          workspaceParams.parse(req.params).id,
          body.parse(req.body),
        ),
    );
  }
  app.post(
    root + '/:eventId/edit',
    {
      schema: {
        params: json(params),
        body: json(familyEdit),
        response: { 200: json(familySaved) },
      },
    },
    (req) => {
      const { id, eventId } = params.parse(req.params);
      return store.edit(actor(req), id, eventId, familyEdit.parse(req.body));
    },
  );
  app.post(
    root + '/:eventId/remove',
    {
      schema: {
        params: json(params),
        body: json(familyRemove),
        response: { 200: json(familyRemoved) },
      },
    },
    (req) => {
      const { id, eventId } = params.parse(req.params);
      return store.remove(
        actor(req),
        id,
        eventId,
        familyRemove.parse(req.body),
      );
    },
  );
}
