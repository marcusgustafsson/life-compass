import { z } from 'zod';
import { goalSchema } from './annual';
import { compassItem } from './planning';
export const goalView = z.object({
  goals: z.array(goalSchema),
  areas: z.array(compassItem),
  assignees: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export const goalEvent = z.object({
  id: z.uuid(),
  goalId: z.uuid(),
  recordedAt: z.iso.datetime(),
  authorId: z.uuid().nullable(),
  authorName: z.string().nullable(),
  kind: z.enum([
    'created',
    'updated',
    'milestone_progress',
    'imported_baseline',
  ]),
  schemaVersion: z.literal(1),
  snapshot: goalSchema,
  reason: z.string(),
});
export const goalHistory = z.object({
  events: z.array(goalEvent),
  nextCursor: z.uuid().nullable(),
});
export const historyQuery = z.object({ before: z.uuid().optional() });
export type GoalEvent = z.infer<typeof goalEvent>;
