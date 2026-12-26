import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  checkInCommand,
  checkInResult,
  journal,
  latestView,
} from '@kompass/contracts/check-ins';
import { createCheckInStore } from '@kompass/database/check-ins';

export function registerCheckIns(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (request: FastifyRequest) => string,
) {
  const store = createCheckInStore(pool);
  const root = '/api/check-ins';
  const json = (schema: z.ZodType) =>
    z.toJSONSchema(schema, { target: 'draft-7', io: 'input' });
  const query = z.strictObject({ workspace: z.uuid().optional() });
  app.get(root, { schema: { response: { 200: json(journal) } } }, (req) =>
    store.read(actor(req)),
  );
  app.get(
    root + '/latest',
    {
      schema: { querystring: json(query), response: { 200: json(latestView) } },
    },
    (req) => store.latest(actor(req), query.parse(req.query).workspace),
  );
  // Keep unknown keys until strict Zod validation instead of stripping them while trying union branches.
  const body = z.toJSONSchema(checkInCommand, {
    target: 'draft-7',
    io: 'input',
    override: ({ jsonSchema }) => {
      delete jsonSchema.additionalProperties;
    },
  });
  app.post(
    root,
    { schema: { body, response: { 200: json(checkInResult) } } },
    (req) => store.write(actor(req), checkInCommand.parse(req.body)),
  );
}
