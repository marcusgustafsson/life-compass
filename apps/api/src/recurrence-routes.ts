import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  recurrenceChangeInput,
  recurrenceChangePreview,
  recurrenceChange,
  recurrenceInput,
  recurrenceCreate,
  recurrencePreview,
  recurrenceList,
  seriesSchema,
} from '@kompass/contracts/recurrence';
import { workspaceParams } from '@kompass/contracts/planning';
import { createRecurrenceStore } from '@kompass/database/recurrence';
const params = workspaceParams.extend({ seriesId: z.uuid() });
const json = (schema: z.ZodType) =>
  // AJV cannot apply defaults inside a union. Zod applies them after choosing
  // the variant; all JSON-schema type/shape constraints remain in place.
  JSON.parse(
    JSON.stringify(
      z.toJSONSchema(schema, { io: 'input', target: 'draft-7' }),
      (key, value) => (key === 'default' ? undefined : value),
    ),
  );
export function registerRecurrenceRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createRecurrenceStore(pool),
    root = '/api/workspaces/:id/recurrence';
  app.get(
    root,
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(recurrenceList) },
      },
    },
    (req) => store.list(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/:seriesId',
    { schema: { params: json(params), response: { 200: json(seriesSchema) } } },
    (req) => {
      const p = params.parse(req.params);
      return store.get(actor(req), p.id, p.seriesId);
    },
  );
  app.post(
    root + '/preview',
    {
      schema: {
        params: json(workspaceParams),
        body: json(recurrenceInput),
        response: { 200: json(recurrencePreview) },
      },
    },
    (req) =>
      store.preview(
        actor(req),
        workspaceParams.parse(req.params).id,
        recurrenceInput.parse(req.body),
      ),
  );
  app.post(
    root,
    {
      schema: {
        params: json(workspaceParams),
        body: json(recurrenceCreate),
        response: { 200: json(seriesSchema) },
      },
    },
    (req) =>
      store.create(
        actor(req),
        workspaceParams.parse(req.params).id,
        recurrenceCreate.parse(req.body),
      ),
  );
  app.post(
    root + '/:seriesId/preview-change',
    {
      schema: {
        params: json(params),
        body: json(recurrenceChangeInput),
        response: { 200: json(recurrenceChangePreview) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.previewChange(
        actor(req),
        p.id,
        p.seriesId,
        recurrenceChangeInput.parse(req.body),
      );
    },
  );
  app.post(
    root + '/:seriesId/change',
    {
      schema: {
        params: json(params),
        body: json(recurrenceChange),
        response: { 200: json(seriesSchema) },
      },
    },
    (req) => {
      const p = params.parse(req.params);
      return store.change(
        actor(req),
        p.id,
        p.seriesId,
        recurrenceChange.parse(req.body),
      );
    },
  );
}
