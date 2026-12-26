import { taskStatus } from './everyday';
import { z } from 'zod';
import { weekDate, guideNotes } from './weekly';
import { shoppingItem, shoppingList, mealDTO } from './food';

const token = z.string().regex(/^[a-f0-9]{64}$/);
const version = z.number().int().positive();
export const confirmation = z.strictObject({ token, expectedVersion: version });
export const agreementSnapshot = z.object({
  schemaVersion: z.literal(1),
  week: weekDate,
  notes: guideNotes,
  focus: z.string(),
  recovery: z.string(),
  priorities: z.array(z.string()),
  tasks: z.array(
    z.object({
      title: z.string(),
      assigneeName: z.string().nullable(),
      plannedDate: z.iso.date().nullable(),
      status: taskStatus,
    }),
  ),
  events: z.array(
    z.object({ title: z.string(), start: z.string(), end: z.string() }),
  ),
  timeZone: z.string(),
  dinners: z
    .array(mealDTO.pick({ kind: true, title: true, servings: true }).nullable())
    .length(7),
  groceries: z.array(
    shoppingItem.pick({ name: true, amount: true, unit: true, status: true }),
  ),
  trip: shoppingList.shape.task
    .unwrap()
    .omit({ id: true, version: true, assigneeId: true })
    .nullable(),
});
export const agreementPreview = z.object({
  token,
  version,
  snapshot: agreementSnapshot,
});
export const agreementRecord = z.object({
  recordedAt: z.iso.datetime(),
  snapshot: agreementSnapshot,
});
export const agreementHistory = z.array(agreementRecord);
export type AgreementSnapshot = z.infer<typeof agreementSnapshot>;
export type Confirmation = z.infer<typeof confirmation>;
