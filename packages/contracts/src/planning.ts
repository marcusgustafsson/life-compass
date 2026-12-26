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

export const defaultAreaTitles = [
  'Familj',
  'Parrelation',
  'Hälsa och välmående',
  'Karriär',
  'Ekonomi',
  'Upplevelser och resor',
  'Personlig utveckling',
  'Återhämtning och balans',
  'Vänner och sociala relationer',
] as const;
const areaIds = z.array(z.uuid()).min(1);
export const areaOrder = z
  .object({ expected: areaIds, ordered: areaIds })
  .refine(({ expected, ordered }) => {
    const ids = new Set(ordered);
    return (
      ids.size === ordered.length &&
      expected.length === ordered.length &&
      new Set(expected).size === expected.length &&
      expected.every((id) => ids.has(id))
    );
  }, 'Expected a permutation');
const score = z.number().int().min(1).max(10).nullable().default(null);
const note = z.string().max(2000).default('');
export const assessmentEntryInput = z.object({
  areaId: z.uuid(),
  satisfaction: score,
  importance: score,
  target: score,
  desired: note,
  priority: note,
  reflection: note,
  improvement: note,
  working: note,
  nextAction: note,
});
export const latestWheel = z.object({
  latest: z
    .object({
      assessedOn: z.iso.date(),
      entries: z.array(
        z.object({
          areaTitle: z.string(),
          satisfaction: score,
          importance: score,
          target: score,
        }),
      ),
    })
    .nullable(),
});
export const assessmentInput = z
  .object({
    title: z.string().trim().min(1).max(80),
    assessedOn: z.iso.date(),
    entries: z
      .array(
        assessmentEntryInput
          .extend({
            expectedAreaVersion: z.number().int().positive().optional(),
          })
          .refine(
            ({ areaId: _id, expectedAreaVersion: _version, ...fields }) =>
              Object.values(fields).some(
                (v) => typeof v === 'number' || v?.trim(),
              ),
            'Empty assessment area',
          ),
      )
      .min(1)
      .max(30),
  })
  .refine(
    (v) => new Set(v.entries.map((e) => e.areaId)).size === v.entries.length,
    'Duplicate area',
  );
export type AssessmentInput = z.infer<typeof assessmentInput>;
export const assessmentSchema = z.object({
  id: z.uuid(),
  workspaceId: z.uuid(),
  title: z.string(),
  assessedOn: z.iso.date(),
  recordedAt: z.iso.datetime(),
  entries: z.array(
    assessmentEntryInput.extend({
      areaTitle: z.string(),
      areaDescription: z.string().nullable(),
    }),
  ),
});
export const assessmentsSchema = z.object({
  assessments: z.array(assessmentSchema),
});
export type Assessment = z.infer<typeof assessmentSchema>;

export const sharedField = z.enum([
  'satisfaction',
  'importance',
  'target',
  'desired',
  'priority',
  'reflection',
  'improvement',
  'working',
  'nextAction',
]);
const fieldSelection = z
  .array(sharedField)
  .min(1)
  .max(sharedField.options.length)
  .refine(
    (fields) => new Set(fields).size === fields.length,
    'Duplicate field',
  );
const selection = z.strictObject({ areaId: z.uuid(), fields: fieldSelection });
export const shareInput = z
  .strictObject({
    destinationWorkspaceId: z.uuid(),
    expectedAuthorName: z.string().min(1).max(80),
    title: z.string().trim().min(1).max(80),
    selections: z.array(selection).min(1).max(30).optional(),
    // Old clients select the same fields for every area.
    areaIds: z.array(z.uuid()).min(1).max(30).optional(),
    fields: fieldSelection.optional(),
  })
  .refine((input) => {
    const ids = input.selections?.map((row) => row.areaId) ?? input.areaIds;
    if (!ids || new Set(ids).size !== ids.length) return false;
    return input.selections
      ? input.fields === undefined && input.areaIds === undefined
      : input.fields !== undefined;
  }, 'Use one selection format with unique areas');
export const directShareInput = shareInput.safeExtend({
  recipientId: z.uuid(),
  expectedRecipientName: z.string().min(1).max(80),
  selections: z.array(selection).min(1).max(30),
});
export type DirectShareInput = z.infer<typeof directShareInput>;
export type ShareInput = z.infer<typeof shareInput>;
const sharedScore = z.number().int().min(1).max(10).optional();
const sharedNote = z.string().optional();
export const sharedEntry = z.object({
  areaTitle: z.string(),
  satisfaction: sharedScore,
  importance: sharedScore,
  target: sharedScore,
  desired: sharedNote,
  priority: sharedNote,
  reflection: sharedNote,
  improvement: sharedNote,
  working: sharedNote,
  nextAction: sharedNote,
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
export const directCopy = sharedCopy.extend({
  recipientId: z.uuid(),
  recipientName: z.string(),
});
export const directCopies = z.object({ copies: z.array(directCopy) });
export type DirectCopy = z.infer<typeof directCopy>;
export const sharedCopies = z.object({ copies: z.array(sharedCopy) });
export const assessmentParams = workspaceParams.extend({
  assessmentId: z.uuid(),
});
export type SharedCopy = z.infer<typeof sharedCopy>;
export type SharedField = z.infer<typeof sharedField>;
