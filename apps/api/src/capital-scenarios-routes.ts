import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { workspaceParams } from '@kompass/contracts/planning';
import { archivedQuery } from '@kompass/contracts/finance';
import {
  savedScenarioInput,
  savedScenarioUpdate,
  savedScenarioDTO,
  savedScenariosView,
  archivedScenariosView,
} from '@kompass/contracts/capital-scenarios';
import { createCapitalScenarioStore } from '@kompass/database/capital-scenarios';
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
const params = workspaceParams.extend({
  recordId: z.uuid().transform((v) => v.toLowerCase()),
});
const error = json(z.object({ code: z.string() }));
const responses = (schema: z.ZodType) => ({
  200: json(schema),
  400: error,
  401: error,
  403: error,
  404: error,
  409: error,
});
export function registerCapitalScenarioRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createCapitalScenarioStore(pool),
    root = '/api/workspaces/:id/finance/scenarios';
  app.get(
    root,
    {
      schema: {
        params: json(workspaceParams),
        response: responses(savedScenariosView),
      },
    },
    (req) => store.read(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/archived',
    {
      schema: {
        params: json(workspaceParams),
        querystring: json(archivedQuery),
        response: responses(archivedScenariosView),
      },
    },
    (req) =>
      store.archived(
        actor(req),
        workspaceParams.parse(req.params).id,
        archivedQuery.parse(req.query).before,
      ),
  );
  app.get(
    root + '/:recordId',
    { schema: { params: json(params), response: responses(savedScenarioDTO) } },
    (req) => {
      const p = params.parse(req.params);
      return store.one(actor(req), p.id, p.recordId);
    },
  );
  app.post(
    root,
    {
      preValidation: async (req) => {
        savedScenarioInput.parse(req.body);
      },
      schema: {
        params: json(workspaceParams),
        body: json(savedScenarioInput),
        response: responses(savedScenarioDTO),
      },
    },
    (req) =>
      store.create(
        actor(req),
        workspaceParams.parse(req.params).id,
        savedScenarioInput.parse(req.body),
      ),
  );
  app.post(
    root + '/:recordId/edit',
    {
      preValidation: async (req) => {
        savedScenarioUpdate.parse(req.body);
      },
      schema: {
        params: json(params),
        body: json(savedScenarioUpdate),
        response: responses(savedScenarioDTO),
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.update(
        actor(req),
        p.id,
        p.recordId,
        savedScenarioUpdate.parse(req.body),
      );
    },
  );
}
