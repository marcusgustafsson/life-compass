import {
  templateInput,
  templateUpdate,
  templateSchema,
  templatesRead,
  applyTemplateInput,
  everydaySummary,
} from '@kompass/contracts/everyday';
import { createChecklistStore } from '@kompass/database/checklists';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import {
  projectInput,
  projectUpdate,
  projectSchema,
  projectsRead,
  taskInput,
  taskUpdate,
  taskSchema,
  tasksRead,
  planningSettings,
  everydayView,
  resourceParams,
} from '@kompass/contracts/everyday';
import { workspaceParams } from '@kompass/contracts/planning';
import { createEverydayStore } from '@kompass/database/everyday';
const json = (schema: z.ZodType) =>
  z.toJSONSchema(schema, { target: 'draft-7' });
const taskQuery = z.object({ view: z.literal('checklist').optional() });
export function registerEverydayRoutes(
  app: FastifyInstance,
  pool: pg.Pool,
  actor: (req: FastifyRequest) => string,
) {
  const store = createEverydayStore(pool),
    root = '/api/workspaces/:id';
  const checklists = createChecklistStore(pool);
  app.get(
    root + '/checklist-templates',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(templatesRead) },
      },
    },
    (req) => checklists.list(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    root + '/checklist-templates',
    {
      schema: {
        params: json(workspaceParams),
        body: json(templateInput),
        response: { 200: json(templateSchema) },
      },
    },
    (req) =>
      checklists.save(
        actor(req),
        workspaceParams.parse(req.params).id,
        templateInput.parse(req.body),
      ),
  );
  app.post(
    root + '/checklist-templates/:resourceId/edit',
    {
      schema: {
        params: json(resourceParams),
        body: json(templateUpdate),
        response: { 200: json(templateSchema) },
      },
    },
    (req) => {
      const p = resourceParams.parse(req.params),
        i = templateUpdate.parse(req.body);
      return checklists.save(
        actor(req),
        p.id,
        i,
        p.resourceId,
        i.expectedVersion,
        i.archived,
      );
    },
  );
  app.post(
    root + '/tasks/:resourceId/apply-template',
    {
      schema: {
        params: json(resourceParams),
        body: json(applyTemplateInput),
        response: { 200: json(taskSchema) },
      },
    },
    (req) => {
      const p = resourceParams.parse(req.params),
        i = applyTemplateInput.parse(req.body);
      return checklists.apply(
        actor(req),
        p.id,
        p.resourceId,
        i.templateId,
        i.expectedVersion,
      );
    },
  );
  app.get(
    root + '/everyday-summary',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(everydaySummary) },
      },
    },
    (req) => store.summary(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/planning-settings',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(planningSettings) },
      },
    },
    (req) => store.settings(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    root + '/planning-settings',
    {
      schema: {
        params: json(workspaceParams),
        body: json(planningSettings),
        response: { 200: json(planningSettings) },
      },
    },
    (req) =>
      store.settings(
        actor(req),
        workspaceParams.parse(req.params).id,
        planningSettings.parse(req.body).timeZone,
      ),
  );
  app.get(
    root + '/everyday/view',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(everydayView) },
      },
    },
    (req) => store.view(actor(req), workspaceParams.parse(req.params).id),
  );
  app.get(
    root + '/projects',
    {
      schema: {
        params: json(workspaceParams),
        response: { 200: json(projectsRead) },
      },
    },
    (req) => store.projects(actor(req), workspaceParams.parse(req.params).id),
  );
  app.post(
    root + '/projects',
    {
      schema: {
        params: json(workspaceParams),
        body: json(projectInput),
        response: { 200: json(projectSchema) },
      },
    },
    (req) =>
      store.saveProject(
        actor(req),
        workspaceParams.parse(req.params).id,
        projectInput.parse(req.body),
      ),
  );
  app.post(
    root + '/projects/:resourceId/edit',
    {
      schema: {
        params: json(resourceParams),
        body: json(projectUpdate),
        response: { 200: json(projectSchema) },
      },
    },
    (req) => {
      const p = resourceParams.parse(req.params),
        i = projectUpdate.parse(req.body);
      return store.saveProject(
        actor(req),
        p.id,
        i,
        p.resourceId,
        i.expectedVersion,
        i.archived,
      );
    },
  );
  app.get(
    root + '/tasks',
    {
      schema: {
        params: json(workspaceParams),
        querystring: json(taskQuery),
        response: { 200: json(tasksRead) },
      },
    },
    (req) =>
      store.tasks(
        actor(req),
        workspaceParams.parse(req.params).id,
        taskQuery.parse(req.query).view,
      ),
  );
  app.post(
    root + '/tasks',
    {
      schema: {
        params: json(workspaceParams),
        body: json(taskInput),
        response: { 200: json(taskSchema) },
      },
    },
    (req) =>
      store.saveTask(
        actor(req),
        workspaceParams.parse(req.params).id,
        taskInput.parse(req.body),
      ),
  );
  app.post(
    root + '/tasks/:resourceId/edit',
    {
      schema: {
        params: json(resourceParams),
        body: json(taskUpdate),
        response: { 200: json(taskSchema) },
      },
    },
    (req) => {
      const p = resourceParams.parse(req.params),
        i = taskUpdate.parse(req.body);
      return store.saveTask(
        actor(req),
        p.id,
        i,
        p.resourceId,
        i.expectedVersion,
        i.archived,
      );
    },
  );
}
