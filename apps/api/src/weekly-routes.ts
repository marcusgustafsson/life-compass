import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { workspaceParams } from '@kompass/contracts/planning';
import {
  weekDate,
  weeklyContext,
  weeklyView,
  weeklyPlanInput,
  weeklyPlanSchema,
  weeklyContributionInput,
  weeklyContributionSchema,
} from '@kompass/contracts/weekly';
import { createWeeklyStore } from '@kompass/database/weekly';
const params = workspaceParams.extend({ week: weekDate });
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
export function registerWeeklyRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createWeeklyStore(pool),
    root = '/api/workspaces/:id/weekly';
  app.get(
    root + '/context',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(weeklyContext) },
      },
    },
    (req) => store.context(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/:week',
    { schema: { params: json(params), response: { 200: json(weeklyView) } } },
    (req) => {
      const p = params.parse(req.params);
      return store.read(actor(req), p.id, p.week);
    },
  );
  app.post(
    root + '/:week',
    {
      schema: {
        params: json(params),
        body: json(weeklyPlanInput),
        response: { 200: json(weeklyPlanSchema) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.save(
        actor(req),
        p.id,
        p.week,
        weeklyPlanInput.parse(req.body),
      );
    },
  );
  app.post(
    root + '/:week/contribution',
    {
      schema: {
        params: json(params),
        body: json(weeklyContributionInput),
        response: { 200: json(weeklyContributionSchema) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.contribute(
        actor(req),
        p.id,
        p.week,
        weeklyContributionInput.parse(req.body),
      );
    },
  );
}
