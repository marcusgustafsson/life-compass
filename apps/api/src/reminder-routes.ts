import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { workspaceParams } from '@kompass/contracts/planning';
import {
  deliverySchema,
  inboxQuery,
  inboxSchema,
  reminderInput,
  reminderUpdate,
  mutationVersion,
  preferenceInput,
  reminderPreference,
  reminderSchema,
  reminderContext,
  reminderView,
} from '@kompass/contracts/reminders';
import { createReminderStore } from '@kompass/database/reminders';
const params = workspaceParams.extend({
  reminderId: z.uuid().transform((value) => value.toLowerCase()),
});
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
export function registerReminderRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createReminderStore(pool),
    root = '/api/workspaces/:id/reminders';
  app.get(
    root + '/context',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(reminderContext) },
      },
    },
    (req) => store.context(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root,
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(reminderView) },
      },
    },
    (req) => store.read(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    root + '/preferences',
    {
      preValidation: async (req) => {
        preferenceInput.parse(req.body);
      },
      schema: {
        params: json(workspaceParams),
        body: json(preferenceInput),
        response: { 200: json(reminderPreference) },
      },
    },
    (req) =>
      store.preferences(
        actor(req),
        workspaceParams.parse(req.params).id,
        preferenceInput.parse(req.body),
      ),
  );
  app.post(
    root,
    {
      preValidation: async (req) => {
        reminderInput.parse(req.body);
      },
      schema: {
        params: json(workspaceParams),
        body: json(reminderInput),
        response: { 200: json(reminderSchema) },
      },
    },
    (req) =>
      store.create(
        actor(req),
        workspaceParams.parse(req.params).id,
        reminderInput.parse(req.body),
      ),
  );
  app.post(
    root + '/:reminderId/edit',
    {
      preValidation: async (req) => {
        reminderUpdate.parse(req.body);
      },
      schema: {
        params: json(params),
        body: json(reminderUpdate),
        response: { 200: json(reminderSchema) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.update(
        actor(req),
        p.id,
        p.reminderId,
        reminderUpdate.parse(req.body),
      );
    },
  );
  app.post(
    root + '/:reminderId/cancel',
    {
      preValidation: async (req) => {
        mutationVersion.parse(req.body);
      },
      schema: {
        params: json(params),
        body: json(mutationVersion),
        response: { 200: json(reminderSchema) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.cancel(
        actor(req),
        p.id,
        p.reminderId,
        mutationVersion.parse(req.body).expectedVersion,
      );
    },
  );
  app.get(
    root + '/inbox',
    {
      schema: {
        params: json(workspaceParams),
        querystring: json(inboxQuery),
        response: { 200: json(inboxSchema) },
      },
    },
    (req) => {
      const q = inboxQuery.parse(req.query);
      return store.inbox(
        actor(req),
        workspaceParams.parse(req.params).id,
        q.before,
        q.includeDismissed === 'true',
      );
    },
  );
  const deliveryParams = workspaceParams.extend({ deliveryId: z.uuid() });
  app.post(
    root + '/deliveries/:deliveryId/dismiss',
    {
      schema: {
        params: json(deliveryParams),
        body: json(z.strictObject({})),
        response: { 200: json(deliverySchema) },
      },
    },
    (req) => {
      const p = deliveryParams.parse(req.params);
      return store.dismiss(actor(req), p.id, p.deliveryId);
    },
  );
  app.post(
    root + '/:reminderId/retry',
    {
      preValidation: async (req) => {
        mutationVersion.parse(req.body);
      },
      schema: {
        params: json(params),
        body: json(mutationVersion),
        response: { 200: json(reminderSchema) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.retry(
        actor(req),
        p.id,
        p.reminderId,
        mutationVersion.parse(req.body).expectedVersion,
      );
    },
  );
}
