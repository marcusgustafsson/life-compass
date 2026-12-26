import { z } from 'zod';
import { familyKind, familyOccasion } from './annual';
import { calendarDate } from './calendar';

const version = z.number().int().positive();
const classification = { kind: familyKind, projectId: z.uuid().nullable() };
export const familyCreate = z
  .strictObject({
    ...classification,
    requestId: z.uuid(),
    title: z.string().trim().min(1).max(80),
    startDate: calendarDate,
    lastDate: calendarDate,
  })
  .refine(
    ({ startDate, lastDate }) =>
      lastDate >= startDate &&
      Date.parse(lastDate) - Date.parse(startDate) <= 30 * 86400000,
  );
export const familySaved = z.object({ eventId: z.uuid() });
export const familyLink = z.strictObject({
  ...classification,
  ...familySaved.shape,
  expectedEventVersion: version,
});
export const familyRemove = z.strictObject({
  expectedVersion: version,
  expectedEventVersion: version,
});
export const familyEdit = familyRemove.extend({
  ...classification,
  highlight: z.string().trim().max(1000),
});
export const familyRemoved = z.object({ ok: z.literal(true) });
const activity = familyOccasion.extend({
  eventVersion: version,
  version,
  archived: z.boolean(),
  projectId: classification.projectId,
  highlight: z.string(),
});
export const familyView = z.object({
  visions: z.array(z.string()),
  values: z.array(z.string()),
  parenting: z.string(),
  projects: z.array(z.object({ id: z.uuid(), title: z.string() })),
  activities: z.array(activity),
});
export type FamilyView = z.infer<typeof familyView>;
export type FamilyActivity = z.infer<typeof activity>;
export type FamilyCreate = z.infer<typeof familyCreate>;
export type FamilyEdit = z.infer<typeof familyEdit>;
export type FamilyLink = z.infer<typeof familyLink>;
export type FamilyRemove = z.infer<typeof familyRemove>;
