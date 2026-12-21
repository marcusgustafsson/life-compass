import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { workspaceParams } from '@kompass/contracts/planning';
import { archivedQuery } from '@kompass/contracts/finance';
import {
  savingsInput,
  savingsUpdate,
  savingsDTO,
  expenseInput,
  expenseUpdate,
  expenseDTO,
  planningQuery,
  planningView,
  savingsArchivedView,
  expensesArchivedView,
} from '@kompass/contracts/finance-planning';
import { createFinancePlanningStore } from '@kompass/database/finance-planning';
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
export function registerFinancePlanningRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createFinancePlanningStore(pool),
    root = '/api/workspaces/:id/finance/planning';
  app.get(
    root,
    {
      schema: {
        params: json(workspaceParams),
        querystring: json(planningQuery),
        response: responses(planningView),
      },
    },
    (req) =>
      store.read(
        actor(req),
        workspaceParams.parse(req.params).id,
        planningQuery.parse(req.query).month,
      ),
  );
  for (const d of [
    {
      kind: 'savings',
      input: savingsInput,
      update: savingsUpdate,
      dto: savingsDTO,
      archive: savingsArchivedView,
      create: store.createSavings,
      edit: store.updateSavings,
      list: store.archivedSavings,
    },
    {
      kind: 'expenses',
      input: expenseInput,
      update: expenseUpdate,
      dto: expenseDTO,
      archive: expensesArchivedView,
      create: store.createExpense,
      edit: store.updateExpense,
      list: store.archivedExpenses,
    },
  ]) {
    const path = root + '/' + d.kind;
    app.get(
      path + '/archived',
      {
        schema: {
          params: json(workspaceParams),
          querystring: json(archivedQuery),
          response: responses(d.archive),
        },
      },
      (req) =>
        d.list(
          actor(req),
          workspaceParams.parse(req.params).id,
          archivedQuery.parse(req.query).before,
        ),
    );
    app.post(
      path,
      {
        preValidation: async (req) => {
          d.input.parse(req.body);
        },
        schema: {
          params: json(workspaceParams),
          body: json(d.input),
          response: responses(d.dto),
        },
      },
      (req) =>
        d.create(
          actor(req),
          workspaceParams.parse(req.params).id,
          d.input.parse(req.body),
        ),
    );
    app.post(
      path + '/:recordId/edit',
      {
        preValidation: async (req) => {
          d.update.parse(req.body);
        },
        schema: {
          params: json(params),
          body: json(d.update),
          response: responses(d.dto),
        },
      },
      (req) => {
        const p = params.parse(req.params);
        return d.edit(actor(req), p.id, p.recordId, d.update.parse(req.body));
      },
    );
  }
}
