import { z } from 'zod';
import { goalSchema, milestoneSchema, planInput } from './annual';
import { compassItem } from './planning';
const title = z.string().trim().min(1).max(80),
  text = z.string().max(4000),
  link = z.uuid().nullable(),
  date = z.iso.date().nullable();
export const projectStatus = z.enum([
  'planned',
  'in_progress',
  'paused',
  'completed',
]);
export const taskStatus = z.enum([
  'inbox',
  'planned',
  'in_progress',
  'completed',
  'paused',
]);
export const priority = z.enum(['low', 'normal', 'high']);
export const checklistEntry = z.object({
  id: z.uuid(),
  text: z.string().trim().min(1).max(200),
  done: z.boolean(),
});
export const checklist = z
  .array(checklistEntry)
  .max(30)
  .refine(
    (rows) => new Set(rows.map((r) => r.id)).size === rows.length,
    'Checklist IDs must be unique',
  );
const projectContext = z.object({
  purpose: text,
  notes: text,
  decisions: text,
  nextStep: text,
});
const projectFields = projectContext.partial().extend({
  title,
  description: text,
  outcome: text,
  areaId: link,
  goalId: link,
  assigneeId: link,
  status: projectStatus,
  startDate: date,
  targetDate: date,
});
const dates = (v: { startDate: string | null; targetDate: string | null }) =>
  !v.startDate || !v.targetDate || v.targetDate >= v.startDate;
export const projectInput = projectFields
  .extend({
    description: text.default(''),
    outcome: text.default(''),
    purpose: text.default(''),
    notes: text.default(''),
    decisions: text.default(''),
    nextStep: text.default(''),
    areaId: link.default(null),
    goalId: link.default(null),
    assigneeId: link.default(null),
    status: projectStatus.default('planned'),
    startDate: date.default(null),
    targetDate: date.default(null),
  })
  .refine(dates, 'Target date precedes start');
const version = z.number().int().positive();
export const projectUpdate = projectFields
  .extend({ expectedVersion: version, archived: z.boolean() })
  .refine(dates, 'Target date precedes start');
export const projectSchema = projectFields.extend({
  ...projectContext.shape,
  id: z.uuid(),
  workspaceId: z.uuid(),
  assigneeName: z.string().nullable(),
  archived: z.boolean(),
  version,
});
const taskFields = z.object({
  title,
  description: text,
  dueDate: date,
  plannedDate: date,
  priority,
  assigneeId: link,
  areaId: link,
  goalId: link,
  milestoneId: link,
  projectId: link,
  parentId: link,
  status: taskStatus,
  checklist,
});
export const taskInput = taskFields.extend({
  description: text.default(''),
  dueDate: date.default(null),
  plannedDate: date.default(null),
  priority: priority.default('normal'),
  assigneeId: link.default(null),
  areaId: link.default(null),
  goalId: link.default(null),
  milestoneId: link.default(null),
  projectId: link.default(null),
  parentId: link.default(null),
  status: taskStatus.default('inbox'),
  checklist: checklist.default([]),
});
export const taskUpdate = taskFields.extend({
  expectedVersion: version,
  archived: z.boolean(),
});
export const taskSchema = taskFields.extend({
  seriesId: z.uuid().nullable().optional(),
  occurrenceDate: z.iso.date().nullable().optional(),
  id: z.uuid(),
  workspaceId: z.uuid(),
  assigneeName: z.string().nullable(),
  completedAt: z.iso.datetime().nullable(),
  archived: z.boolean(),
  version,
});
export const projectsRead = z.object({ projects: z.array(projectSchema) });
export const planningSettings = planInput.pick({ timeZone: true });
export const tasksRead = z.object({
  tasks: z.array(taskSchema),
  asOf: z.iso.date(),
  timeZone: z.string(),
});
export const templateInput = z.object({
  title,
  entries: z.array(z.string().trim().min(1).max(200)).min(1).max(30),
});
export const templateUpdate = templateInput.extend({
  expectedVersion: version,
  archived: z.boolean(),
});
export const templateSchema = templateInput.extend({
  id: z.uuid(),
  workspaceId: z.uuid(),
  archived: z.boolean(),
  version,
});
export const templatesRead = z.object({ templates: z.array(templateSchema) });
export const applyTemplateInput = z.object({
  templateId: z.uuid(),
  expectedVersion: version,
});
const projectProgress = z.object({
  id: z.uuid(),
  title: z.string(),
  status: projectStatus,
  completed: z.number().int().nonnegative(),
  eligible: z.number().int().nonnegative(),
  paused: z.number().int().nonnegative(),
});
export const everydaySummary = z.object({
  shopping: z
    .object({
      week: z.iso.date(),
      former: z.boolean(),
      title,
      assigneeName: z.string().nullable(),
      plannedDate: date,
    })
    .nullable(),
  timeZone: z.string(),
  asOf: z.iso.date(),
  inbox: z.number().int().nonnegative(),
  open: z.number().int().nonnegative(),
  attention: z.number().int().nonnegative(),
  projects: z.array(projectProgress),
});
export type Template = z.infer<typeof templateSchema>;
export type TemplateInput = z.infer<typeof templateInput>;
export const everydayView = tasksRead.extend({
  templates: z.array(templateSchema),
  projectProgress: z.array(projectProgress),
  projects: z.array(projectSchema),
  goals: z.array(goalSchema),
  areas: z.array(compassItem),
  milestones: z.array(milestoneSchema),
  assignees: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export const resourceParams = z.object({ id: z.uuid(), resourceId: z.uuid() });
export const taskFilters = z.strictObject({
  project: z.uuid().optional(),
  goal: z.uuid().optional(),
});
export type Task = z.infer<typeof taskSchema>;
export type Project = z.infer<typeof projectSchema>;
export type TaskInput = z.infer<typeof taskInput>;
export type ProjectInput = z.infer<typeof projectInput>;
export type ProjectUpdate = z.infer<typeof projectUpdate>;
export type EverydayView = z.infer<typeof everydayView>;
