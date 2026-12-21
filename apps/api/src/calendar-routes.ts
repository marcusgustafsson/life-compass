import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  eventInput,
  eventUpdate,
  eventSchema,
  calendarQuery,
  calendarView,
  calendarContext,
} from '@kompass/contracts/calendar';
import { workspaceParams } from '@kompass/contracts/planning';
import { createCalendarStore } from '@kompass/database/calendar';
const params = workspaceParams.extend({ eventId: z.uuid() });
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { io: 'input', target: 'draft-7' });
export function registerCalendarRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createCalendarStore(pool),
    root = '/api/workspaces/:id/calendar';
  app.get(
    root + '/context',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(calendarContext) },
      },
    },
    (req) => store.context(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/events/:eventId',
    { schema: { params: json(params), response: { 200: json(eventSchema) } } },
    (req) => {
      const p = params.parse(req.params);
      return store.get(actor(req), p.id, p.eventId);
    },
  );
  app.get(
    root + '/view',
    {
      schema: {
        params: json(workspaceParams),
        querystring: json(calendarQuery),
        response: { 200: json(calendarView) },
      },
    },
    (req) =>
      store.view(
        actor(req),
        workspaceParams.parse(req.params).id,
        calendarQuery.parse(req.query),
      ),
  );
  app.post(
    root + '/events',
    {
      schema: {
        params: json(workspaceParams),
        body: json(eventInput),
        response: { 200: json(eventSchema) },
      },
    },
    (req) =>
      store.save(
        actor(req),
        workspaceParams.parse(req.params).id,
        eventInput.parse(req.body),
      ),
  );
  app.post(
    root + '/events/:eventId/edit',
    {
      schema: {
        params: json(params),
        body: json(eventUpdate),
        response: { 200: json(eventSchema) },
      },
    },
    (req) => {
      const p = params.parse(req.params),
        input = eventUpdate.parse(req.body);
      return store.save(
        actor(req),
        p.id,
        input,
        p.eventId,
        input.expectedVersion,
        input.archived,
      );
    },
  );
}
