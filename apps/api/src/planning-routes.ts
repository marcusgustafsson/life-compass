import { createExerciseStore } from '@kompass/database/exercises';
import {
  aspirations,
  exerciseList,
  exerciseSession,
  exerciseInput,
  exerciseCopy,
  exerciseShare,
  directExerciseInput,
  directExercise,
  directExercises,
} from '@kompass/contracts/exercises';
import { createSharingStore } from '@kompass/database/sharing';
import {
  sharedCopies,
  directCopy,
  directCopies,
  directShareInput,
  sharedCopy,
  shareInput,
  assessmentParams,
} from '@kompass/contracts/planning';
import { createAssessmentStore } from '@kompass/database/assessments';
import {
  areaOrder,
  latestWheel,
  assessmentInput,
  assessmentSchema,
  assessmentsSchema,
} from '@kompass/contracts/planning';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  currentMission,
  missionHistory,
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
  app.get(
    '/api/workspaces/:id/mission',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(currentMission) },
      },
    },
    async (req) =>
      store.currentMission(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    '/api/workspaces/:id/mission/history',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(missionHistory) },
      },
    },
    async (req) =>
      store.missionHistory(actor(req), workspaceParams.parse(req.params).id),
  );
  const sharing = createSharingStore(pool);
  // Preserve unknown audience fields until strict validation. Stripping them could widen disclosure.
  const shareBody = (schema: z.ZodType) =>
    z.toJSONSchema(schema, {
      target: 'draft-7',
      io: 'input',
      override: ({ jsonSchema }) => {
        delete jsonSchema.additionalProperties;
      },
    });
  app.get(
    '/api/workspaces/:id/direct-wheels',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(directCopies) },
      },
    },
    (req) => sharing.directed(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    '/api/workspaces/:id/assessments/:assessmentId/share-direct',
    {
      schema: {
        params: json(assessmentParams),
        body: shareBody(directShareInput),
        response: { 200: json(directCopy) },
      },
    },
    (req) => {
      const params = assessmentParams.parse(req.params);
      return sharing.publish(
        actor(req),
        params.id,
        params.assessmentId,
        directShareInput.parse(req.body),
      );
    },
  );
  app.post(
    '/api/direct-wheels/:id/revoke',
    {
      schema: {
        params: json(workspaceParams),
        body: json(z.object({})),
        response: { 200: json(z.object({ ok: z.boolean() })) },
      },
    },
    (req) =>
      sharing.revokeDirect(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    '/api/workspaces/:id/shared',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(sharedCopies) },
      },
    },
    async (req) =>
      sharing.list(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    '/api/published-assessments',
    { schema: { response: { 200: json(sharedCopies) } } },
    async (req) => sharing.published(actor(req)),
  );
  app.post(
    '/api/workspaces/:id/assessments/:assessmentId/share',
    {
      schema: {
        params: json(assessmentParams),
        body: shareBody(shareInput),
        response: { 200: json(sharedCopy) },
      },
    },
    async (req) => {
      const p = assessmentParams.parse(req.params);
      return sharing.publish(
        actor(req),
        p.id,
        p.assessmentId,
        shareInput.parse(req.body),
      );
    },
  );
  app.post(
    '/api/published-assessments/:id/revoke',
    {
      schema: {
        params: json(workspaceParams),
        body: json(z.object({})),
        response: { 200: json(z.object({ ok: z.boolean() })) },
      },
    },
    async (req) =>
      sharing.revoke(actor(req), workspaceParams.parse(req.params).id),
  );
  const exercises = createExerciseStore(pool);
  const root = '/api/workspaces/:id/exercises';
  app.get(
    root + '/direct',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(directExercises) },
      },
    },
    (req) =>
      exercises.directed(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    root + '/:itemId/direct',
    {
      schema: {
        params: json(itemParams),
        body: shareBody(directExerciseInput),
        response: { 200: json(directExercise) },
      },
    },
    (req) => {
      const params = itemParams.parse(req.params);
      return exercises.send(
        actor(req),
        params.id,
        params.itemId,
        directExerciseInput.parse(req.body),
      );
    },
  );
  app.post(
    '/api/direct-exercises/:id/revoke',
    {
      schema: {
        params: json(workspaceParams),
        body: json(z.object({})),
        response: { 200: json(z.object({ ok: z.boolean() })) },
      },
    },
    (req) =>
      exercises.revokeDirect(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/aspirations',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(aspirations) },
      },
    },
    async (req) =>
      exercises.aspirations(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root,
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(exerciseList) },
      },
    },
    async (req) =>
      exercises.list(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    root,
    {
      schema: {
        params: json(workspaceParams),
        body: json(exerciseInput),
        response: { 200: json(exerciseSession) },
      },
    },
    async (req) =>
      exercises.save(
        actor(req),
        workspaceParams.parse(req.params).id,
        exerciseInput.parse(req.body),
      ),
  );
  app.post(
    root + '/:itemId/share',
    {
      schema: {
        params: json(itemParams),
        body: shareBody(exerciseShare),
        response: { 200: json(exerciseCopy) },
      },
    },
    async (req) => {
      const p = itemParams.parse(req.params);
      return exercises.share(
        actor(req),
        p.id,
        p.itemId,
        exerciseShare.parse(req.body),
      );
    },
  );
  app.post(
    '/api/published-exercises/:id/revoke',
    {
      schema: {
        params: json(workspaceParams),
        body: json(z.object({})),
        response: { 200: json(z.object({ ok: z.boolean() })) },
      },
    },
    async (req) =>
      exercises.revoke(actor(req), workspaceParams.parse(req.params).id),
  );
  const assessments = createAssessmentStore(pool);
  const ok = json(z.object({ ok: z.boolean() }));
  app.post(
    '/api/workspaces/:id/areas/defaults',
    {
      schema: {
        params: json(workspaceParams),
        body: json(z.object({})),
        response: { 200: ok },
      },
    },
    async (req) =>
      assessments.initialize(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    '/api/workspaces/:id/areas/order',
    {
      schema: {
        params: json(workspaceParams),
        body: json(areaOrder),
        response: { 200: ok },
      },
    },
    async (req) =>
      assessments.reorder(
        actor(req),
        workspaceParams.parse(req.params).id,
        areaOrder.parse(req.body),
      ),
  );
  app.get(
    '/api/workspaces/:id/assessments/latest',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(latestWheel) },
      },
    },
    async (req) =>
      assessments.latest(actor(req), workspaceParams.parse(req.params).id),
  );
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
