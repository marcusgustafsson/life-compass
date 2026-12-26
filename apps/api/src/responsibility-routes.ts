import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { createResponsibilityStore } from '@kompass/database/responsibilities';
import {
  householdView,
  householdChange,
  disclosures,
} from '@kompass/contracts/responsibilities';
import { workspaceParams } from '@kompass/contracts/planning';
import { weekDate } from '@kompass/contracts/weekly';
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
export function registerResponsibilities(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createResponsibilityStore(pool),
    path = '/api/workspaces/:id/responsibilities';
  const schema = {
    params: json(workspaceParams),
    response: { 200: json(householdView) },
  };
  app.get(path, { schema }, (req) =>
    store.view(actor(req), workspaceParams.parse(req.params).id),
  );
  // AJV must not strip fields while testing other branches before strict Zod validation.
  const body = z.toJSONSchema(householdChange, {
    io: 'input',
    target: 'draft-7',
    override: ({ jsonSchema }) => {
      delete jsonSchema.additionalProperties;
    },
  });
  app.post(
    path,
    {
      schema: { ...schema, body },
      preValidation: async (req) => {
        householdChange.parse(req.body);
      },
    },
    (req) =>
      store.view(
        actor(req),
        workspaceParams.parse(req.params).id,
        householdChange.parse(req.body),
      ),
  );
  const period = workspaceParams.extend({ week: weekDate });
  app.get(
    path + '/shared/:week',
    { schema: { params: json(period), response: { 200: json(disclosures) } } },
    (req) => {
      const { id, week } = period.parse(req.params);
      return store.shared(actor(req), id, week);
    },
  );
}
