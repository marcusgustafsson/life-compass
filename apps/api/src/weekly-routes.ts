import { createAgreementStore } from '@kompass/database/weekly-agreements';
import {
  agreementHistory,
  agreementPreview,
  agreementRecord,
  confirmation,
} from '@kompass/contracts/weekly-agreements';
import {
  weeklyReviewInput,
  weeklyReviewCreate,
  weeklyReviewPreview,
  weeklyReviewSchema,
  weeklyReviewList,
} from '@kompass/contracts/weekly';
import { createWeeklyReviewStore } from '@kompass/database/weekly-reviews';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { workspaceParams } from '@kompass/contracts/planning';
import {
  weeklyGuide,
  weeklyGuideCommand,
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
  const agreements = createAgreementStore(pool);
  const guide = root + '/:week/guide';
  app.get(
    guide + '/preview',
    {
      schema: {
        params: json(params),
        response: { 200: json(agreementPreview) },
      },
    },
    (req) => {
      const { id, week } = params.parse(req.params);
      return agreements.preview(actor(req), id, week);
    },
  );
  app.get(
    guide + '/history',
    {
      schema: {
        params: json(params),
        response: { 200: json(agreementHistory) },
      },
    },
    (req) => {
      const { id, week } = params.parse(req.params);
      return agreements.history(actor(req), id, week);
    },
  );
  app.post(
    guide + '/confirm',
    {
      preValidation: async (req) => {
        confirmation.parse(req.body);
      },
      schema: {
        params: json(params),
        body: json(confirmation),
        response: { 200: json(agreementRecord) },
      },
    },
    (req) => {
      const { id, week } = params.parse(req.params);
      return agreements.confirm(
        actor(req),
        id,
        week,
        confirmation.parse(req.body),
      );
    },
  );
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
    root + '/:week/guide',
    {
      // Reject foreign fields before Fastify can strip them.
      preValidation: async (req) => {
        weeklyGuideCommand.parse(req.body);
      },
      schema: {
        params: json(params),
        body: json(weeklyGuideCommand),
        response: { 200: json(weeklyGuide) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.guide(
        actor(req),
        p.id,
        p.week,
        weeklyGuideCommand.parse(req.body),
      );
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
  const reviews = createWeeklyReviewStore(pool);
  app.get(
    root + '/:week/reviews',
    {
      schema: {
        params: json(params),
        response: { 200: json(weeklyReviewList) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return reviews.list(actor(req), p.id, p.week);
    },
  );
  app.post(
    root + '/:week/review-preview',
    {
      schema: {
        params: json(params),
        body: json(weeklyReviewInput),
        response: { 200: json(weeklyReviewPreview) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return reviews.preview(
        actor(req),
        p.id,
        p.week,
        weeklyReviewInput.parse(req.body),
      );
    },
  );
  app.post(
    root + '/:week/reviews',
    {
      schema: {
        params: json(params),
        body: json(weeklyReviewCreate),
        response: { 200: json(weeklyReviewSchema) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return reviews.capture(
        actor(req),
        p.id,
        p.week,
        weeklyReviewCreate.parse(req.body),
      );
    },
  );
}
