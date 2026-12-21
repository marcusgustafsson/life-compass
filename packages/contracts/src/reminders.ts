import { z } from 'zod';
import { eventTimingInput } from './calendar';
import { weekDate } from './weekly';

export const reminderLimit = 100;
export const reminderHorizonDays = 366;
const uuid = z.uuid().transform((value) => value.toLowerCase());
const zone = z.string().min(1).max(80);
export const reminderInput = z.strictObject({
  id: uuid,
  title: z.string().trim().min(1).max(80),
  localStart: eventTimingInput.options[1].shape.localStart,
  timeZone: zone,
  disambiguation: z.enum(['reject', 'earlier', 'later']),
  weekStart: weekDate.nullable(),
});
export const mutationVersion = z.strictObject({
  expectedVersion: z.number().int().positive(),
});
export const reminderUpdate = reminderInput.extend(mutationVersion.shape);
export const preferenceInput = z.strictObject({
  enabled: z.boolean(),
  expectedVersion: z.number().int().nonnegative(),
});
export const reminderPreference = z.object({
  enabled: z.boolean(),
  version: z.number().int().nonnegative(),
});
export const reminderSchema = reminderInput.extend({
  workspaceId: z.uuid(),
  userId: z.uuid(),
  dueAt: z.iso.datetime(),
  sourceOffset: z.string().min(1).max(12),
  state: z.enum(['pending', 'retry', 'failed', 'delivered', 'cancelled']),
  attempts: z.number().int().min(0).max(5),
  nextAttemptAt: z.iso.datetime().nullable(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
});
export const reminderContext = z.object({
  timeZone: zone,
  now: z.iso.datetime(),
  localNow: eventTimingInput.options[1].shape.localStart,
});
export const reminderView = z.object({
  preference: reminderPreference,
  reminders: z.array(reminderSchema).max(reminderLimit),
});
export type ReminderInput = z.infer<typeof reminderInput>;
export type ReminderUpdate = z.infer<typeof reminderUpdate>;
export type Reminder = z.infer<typeof reminderSchema>;
export type ReminderPreference = z.infer<typeof reminderPreference>;
