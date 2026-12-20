import { createAssessmentStore } from '@kompass/database/assessments';
import {
  assessmentInput,
  assessmentSchema,
  assessmentsSchema,
} from '@kompass/contracts/planning';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  compassSchema,
  compassItem,
  itemInput,
  itemUpdate,
  workspaceParams,
  itemParams,
} from '@kompass/contracts/planning';
import { createPlanningStore } from '@kompass/database/planning';
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: 'draft-7' });
export function registerPlanningRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createPlanningStore(pool);
  const assessments = createAssessmentStore(pool);
  app.get(
    '/api/workspaces/:id/assessments',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(assessmentsSchema) },
      },
    },
    async (req) =>
      assessments.list(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    '/api/workspaces/:id/assessments',
    {
      schema: {
        params: json(workspaceParams),
        body: json(assessmentInput),
        response: { 200: json(assessmentSchema) },
      },
    },
    async (req) =>
      assessments.create(
        actor(req),
        workspaceParams.parse(req.params).id,
        assessmentInput.parse(req.body),
      ),
  );
  app.get(
    '/api/workspaces/:id/compass',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(compassSchema) },
      },
    },
    async (req) =>
      store.readCompass(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    '/api/workspaces/:id/compass',
    {
      schema: {
        params: json(workspaceParams),
        body: json(itemInput),
        response: { 200: json(compassItem) },
      },
    },
    async (req) =>
      store.createItem(
        actor(req),
        workspaceParams.parse(req.params).id,
        itemInput.parse(req.body),
      ),
  );
  app.post(
    '/api/workspaces/:id/compass/:itemId',
    {
      schema: {
        params: json(itemParams),
        body: json(itemUpdate),
        response: { 200: json(compassItem) },
      },
    },
    async (req) => {
      const p = itemParams.parse(req.params);
      return store.updateItem(
        actor(req),
        p.id,
        p.itemId,
        itemUpdate.parse(req.body),
      );
    },
  );
}
