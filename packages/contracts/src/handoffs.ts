import { z } from 'zod';
import { handoff, handoffInput } from './calendar';
import { weekDate } from './weekly';
export const handoffParams = z.object({ id: z.uuid(), week: weekDate });
export const handoffUpdate = z
  .strictObject({
    expectedVersion: z.number().int().min(0).max(2147483646),
    slots: z.array(handoffInput).max(14),
  })
  .refine(
    ({ slots }) =>
      slots.every((row) => row.assigneeId !== null || row.time === null) &&
      new Set(slots.map((row) => row.date + row.kind)).size === slots.length,
  );
export const handoffWeek = z.strictObject({
  week: weekDate,
  version: z.number().int().nonnegative(),
  slots: z.array(handoff).max(14),
});
export const handoffSchedule = z.strictObject({
  weeks: z.array(handoffWeek).max(5),
  members: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export type HandoffWeek = z.infer<typeof handoffWeek>;
export type HandoffUpdate = z.infer<typeof handoffUpdate>;
export type HandoffSchedule = z.infer<typeof handoffSchedule>;
