import { z } from 'zod';
export const itemKind = z.enum([
  'area',
  'role',
  'mission',
  'value',
  'principle',
  'boundary',
  'vision',
  'more',
  'less',
]);
export const itemInput = z.object({
  kind: itemKind,
  title: z.string().trim().min(1).max(80),
  description: z.string().max(4000).default(''),
  desired: z.string().max(2000).default(''),
  principles: z.string().max(2000).default(''),
});
export const itemUpdate = itemInput.extend({
  archived: z.boolean(),
  expectedVersion: z.number().int().positive(),
});
export const compassItem = itemInput.extend({
  id: z.uuid(),
  workspaceId: z.uuid(),
  archived: z.boolean(),
  version: z.number().int().positive(),
});
export const currentMission = z.object({
  mission: compassItem.pick({ title: true, description: true }).nullable(),
});
export const missionHistory = z.object({
  versions: z.array(
    compassItem
      .omit({ workspaceId: true, kind: true })
      .extend({ recordedAt: z.iso.datetime().nullable() }),
  ),
});
export const compassSchema = z.object({ items: z.array(compassItem) });
export const workspaceParams = z.object({ id: z.uuid() });
export const itemParams = workspaceParams.extend({ itemId: z.uuid() });
export type CompassItem = z.infer<typeof compassItem>;
export type ItemInput = z.infer<typeof itemInput>;
export type ItemUpdate = z.infer<typeof itemUpdate>;

export const assessmentEntryInput = z.object({
  areaId: z.uuid(),
  satisfaction: z.number().int().min(1).max(10),
  importance: z.number().int().min(1).max(10),
  desired: z.string().max(2000).default(''),
  priority: z.string().max(2000).default(''),
  reflection: z.string().max(2000).default(''),
  improvement: z.string().max(2000).default(''),
});
export const assessmentInput = z
  .object({
    title: z.string().trim().min(1).max(80),
    assessedOn: z.iso.date(),
    entries: z.array(assessmentEntryInput).min(1).max(30),
  })
  .refine(
    (v) => new Set(v.entries.map((e) => e.areaId)).size === v.entries.length,
    'Duplicate area',
  );
export const assessmentSchema = z.object({
  id: z.uuid(),
  workspaceId: z.uuid(),
  title: z.string(),
  assessedOn: z.iso.date(),
  recordedAt: z.iso.datetime(),
  entries: z.array(assessmentEntryInput.extend({ areaTitle: z.string() })),
});
export const assessmentsSchema = z.object({
  assessments: z.array(assessmentSchema),
});
export type Assessment = z.infer<typeof assessmentSchema>;

export const sharedField = z.enum([
  'satisfaction',
  'importance',
  'desired',
  'priority',
  'reflection',
  'improvement',
]);
export const shareInput = z
  .object({
    destinationWorkspaceId: z.uuid(),
    expectedAuthorName: z.string().min(1).max(80),
    title: z.string().trim().min(1).max(80),
    areaIds: z.array(z.uuid()).min(1).max(30),
    fields: z.array(sharedField).min(1).max(6),
  })
  .refine(
    (v) =>
      new Set(v.areaIds).size === v.areaIds.length &&
      new Set(v.fields).size === v.fields.length,
    'Duplicate selection',
  );
export const sharedEntry = z.object({
  areaTitle: z.string(),
  satisfaction: z.number().int().min(1).max(10).optional(),
  importance: z.number().int().min(1).max(10).optional(),
  desired: z.string().optional(),
  priority: z.string().optional(),
  reflection: z.string().optional(),
  improvement: z.string().optional(),
});
export const sharedCopy = z.object({
  id: z.uuid(),
  title: z.string(),
  assessedOn: z.iso.date(),
  publishedAt: z.iso.datetime(),
  authorId: z.uuid(),
  authorName: z.string(),
  destinationName: z.string(),
  entries: z.array(sharedEntry),
});
export const sharedCopies = z.object({ copies: z.array(sharedCopy) });
export const assessmentParams = workspaceParams.extend({
  assessmentId: z.uuid(),
});
export type SharedCopy = z.infer<typeof sharedCopy>;
export type SharedField = z.infer<typeof sharedField>;
