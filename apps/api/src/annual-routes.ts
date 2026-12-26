import { registerDirectionRoutes } from './direction-routes';
import {
  goalView,
  goalHistory,
  historyQuery,
} from '@kompass/contracts/goal-history';
import { createGoalHistoryStore } from '@kompass/database/goal-history';
import { annualView } from '@kompass/contracts/annual';
import { createAnnualViewStore } from '@kompass/database/annual-view';
import { annualSummary } from '@kompass/contracts/annual';
import {
  contributionInput,
  contributionSchema,
  reviewInput,
  reviewSchema,
  reviewsRead,
} from '@kompass/contracts/annual';
import { createAnnualReviewStore } from '@kompass/database/annual-reviews';
import {
  milestoneInput,
  milestoneUpdate,
  milestoneSchema,
  milestonesRead,
  milestoneParams,
} from '@kompass/contracts/annual';
import { createMilestoneStore } from '@kompass/database/milestones';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  yearParams,
  goalParams,
  planInput,
  planUpdate,
  annualPlan,
  annualRead,
  goalsSchema,
  goalInput,
  goalUpdate,
  goalSchema,
  goalLinkInput,
} from '@kompass/contracts/annual';
import { workspaceParams } from '@kompass/contracts/planning';
import { createAnnualStore } from '@kompass/database/annual';
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: 'draft-7' });
export function registerAnnualRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  registerDirectionRoutes(app, pool, actor);
  const store = createAnnualStore(pool),
    path = '/api/workspaces/:id/plans/:year';
  app.get(
    '/api/workspaces/:id/annual-summary',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(annualSummary) },
      },
    },
    async (req) =>
      store.summary(actor(req), workspaceParams.parse(req.params).id),
  );
  const history = createGoalHistoryStore(pool);
  app.get(
    '/api/workspaces/:id/goals/:goalId/history',
    {
      schema: {
        params: json(goalParams),
        querystring: json(historyQuery),
        response: { 200: json(goalHistory) },
      },
    },
    async (req) => {
      const p = goalParams.parse(req.params);
      return history.read(
        actor(req),
        p.id,
        p.goalId,
        historyQuery.parse(req.query).before,
      );
    },
  );
  const view = createAnnualViewStore(pool);
  app.get(
    '/api/workspaces/:id/goals/view',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(goalView) },
      },
    },
    async (req) => view.goals(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    path + '/view',
    {
      schema: { params: json(yearParams), response: { 200: json(annualView) } },
    },
    async (req) => {
      const p = yearParams.parse(req.params);
      return view.read(actor(req), p.id, Number(p.year));
    },
  );
  const reviews = createAnnualReviewStore(pool);
  app.get(
    path + '/reviews',
    {
      schema: {
        params: json(yearParams),
        response: { 200: json(reviewsRead) },
      },
    },
    async (req) => {
      const p = yearParams.parse(req.params);
      return reviews.list(actor(req), p.id, Number(p.year));
    },
  );
  app.post(
    path + '/contributions',
    {
      schema: {
        params: json(yearParams),
        body: json(contributionInput),
        response: { 200: json(contributionSchema) },
      },
    },
    async (req) => {
      const p = yearParams.parse(req.params);
      return reviews.contribute(
        actor(req),
        p.id,
        Number(p.year),
        contributionInput.parse(req.body),
      );
    },
  );
  app.post(
    path + '/reviews',
    {
      schema: {
        params: json(yearParams),
        body: json(reviewInput),
        response: { 200: json(reviewSchema) },
      },
    },
    async (req) => {
      const p = yearParams.parse(req.params);
      return reviews.capture(
        actor(req),
        p.id,
        Number(p.year),
        reviewInput.parse(req.body),
      );
    },
  );
  const milestones = createMilestoneStore(pool);
  app.get(
    path + '/milestones',
    {
      schema: {
        params: json(yearParams),
        response: { 200: json(milestonesRead) },
      },
    },
    async (req) => {
      const p = yearParams.parse(req.params);
      return milestones.list(actor(req), p.id, Number(p.year));
    },
  );
  app.post(
    path + '/milestones',
    {
      schema: {
        params: json(yearParams),
        body: json(milestoneInput),
        response: { 200: json(milestoneSchema) },
      },
    },
    async (req) => {
      const p = yearParams.parse(req.params);
      return milestones.save(
        actor(req),
        p.id,
        Number(p.year),
        milestoneInput.parse(req.body),
      );
    },
  );
  app.post(
    path + '/milestones/:milestoneId/edit',
    {
      schema: {
        params: json(milestoneParams),
        body: json(milestoneUpdate),
        response: { 200: json(milestoneSchema) },
      },
    },
    async (req) => {
      const p = milestoneParams.parse(req.params),
        i = milestoneUpdate.parse(req.body);
      return milestones.save(
        actor(req),
        p.id,
        Number(p.year),
        i,
        p.milestoneId,
        i.expectedVersion,
        i.archived,
      );
    },
  );
  app.get(
    path,
    {
      schema: { params: json(yearParams), response: { 200: json(annualRead) } },
    },
    async (req) => {
      const p = yearParams.parse(req.params);
      return store.read(actor(req), p.id, Number(p.year));
    },
  );
  app.post(
    path,
    {
      schema: {
        params: json(yearParams),
        body: json(planInput),
        response: { 200: json(annualPlan) },
      },
    },
    async (req) => {
      const p = yearParams.parse(req.params);
      return store.savePlan(
        actor(req),
        p.id,
        Number(p.year),
        planInput.parse(req.body),
      );
    },
  );
  app.post(
    path + '/edit',
    {
      schema: {
        params: json(yearParams),
        body: json(planUpdate),
        response: { 200: json(annualPlan) },
      },
    },
    async (req) => {
      const p = yearParams.parse(req.params),
        input = planUpdate.parse(req.body);
      return store.savePlan(
        actor(req),
        p.id,
        Number(p.year),
        input,
        input.expectedVersion,
      );
    },
  );
  app.post(
    path + '/goals',
    {
      schema: {
        params: json(yearParams),
        body: json(goalLinkInput),
        response: { 200: json(annualPlan) },
      },
    },
    async (req) => {
      const p = yearParams.parse(req.params),
        i = goalLinkInput.parse(req.body);
      return store.link(
        actor(req),
        p.id,
        Number(p.year),
        i.goalId,
        i.attached,
        i.expectedVersion,
      );
    },
  );
  app.get(
    '/api/workspaces/:id/goals',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(goalsSchema) },
      },
    },
    async (req) =>
      store.goals(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    '/api/workspaces/:id/goals',
    {
      schema: {
        params: json(workspaceParams),
        body: json(goalInput),
        response: { 200: json(goalSchema) },
      },
    },
    async (req) =>
      store.saveGoal(
        actor(req),
        workspaceParams.parse(req.params).id,
        goalInput.parse(req.body),
      ),
  );
  app.post(
    '/api/workspaces/:id/goals/:goalId/edit',
    {
      schema: {
        params: json(goalParams),
        body: json(goalUpdate),
        response: { 200: json(goalSchema) },
      },
    },
    async (req) => {
      const p = goalParams.parse(req.params),
        i = goalUpdate.parse(req.body);
      return store.saveGoal(
        actor(req),
        p.id,
        i,
        p.goalId,
        i.expectedVersion,
        i.archived,
      );
    },
  );
}
