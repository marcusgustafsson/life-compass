import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { workspaceParams } from '@kompass/contracts/planning';
import {
  accountInput,
  accountUpdate,
  accountDTO,
  financeContext,
  balanceView,
  archivedQuery,
  archivedView,
} from '@kompass/contracts/finance';
import { createFinanceStore } from '@kompass/database/finance';
const params = workspaceParams.extend({
  accountId: z.uuid().transform((value) => value.toLowerCase()),
});
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
export function registerFinanceRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createFinanceStore(pool),
    root = '/api/workspaces/:id/finance';
  app.get(
    root + '/context',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(financeContext) },
      },
    },
    (req) => store.context(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/accounts',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(balanceView) },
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
        response: { 200: json(archivedView) },
      },
    },
    (req) =>
      store.archived(
        actor(req),
        workspaceParams.parse(req.params).id,
        archivedQuery.parse(req.query).before,
      ),
  );
  app.post(
    root + '/accounts',
    {
      preValidation: async (req) => {
        accountInput.parse(req.body);
      },
      schema: {
        params: json(workspaceParams),
        body: json(accountInput),
        response: { 200: json(accountDTO) },
      },
    },
    (req) =>
      store.create(
        actor(req),
        workspaceParams.parse(req.params).id,
        accountInput.parse(req.body),
      ),
  );
  app.post(
    root + '/accounts/:accountId/edit',
    {
      preValidation: async (req) => {
        accountUpdate.parse(req.body);
      },
      schema: {
        params: json(params),
        body: json(accountUpdate),
        response: { 200: json(accountDTO) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.update(
        actor(req),
        p.id,
        p.accountId,
        accountUpdate.parse(req.body),
      );
    },
  );
}
