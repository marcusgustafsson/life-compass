import { z } from 'zod';
import { planInput, milestoneSchema } from './annual';
import { taskSchema } from './everyday';
export const calendarDate = z.iso
  .date()
  .refine(
    (v) => v >= '1900-01-01' && v <= '2200-12-31',
    'Unsupported calendar date',
  );
const exclusiveDate = z.iso
  .date()
  .refine(
    (v) => v >= '1900-01-01' && v <= '2201-01-01',
    'Unsupported calendar boundary',
  );
const days = (from: string, to: string) =>
  (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000;
export const calendarQuery = z
  .object({ from: calendarDate, to: exclusiveDate })
  .refine((v) => {
    const count = days(v.from, v.to);
    return count > 0 && count <= 42;
  }, 'Calendar range must contain 1–42 dates');
const allDayInput = z
  .object({
    kind: z.literal('all_day'),
    startDate: calendarDate,
    endDate: exclusiveDate,
  })
  .refine((v) => {
    const count = days(v.startDate, v.endDate);
    return count > 0 && count <= 31;
  }, 'All-day events must contain 1–31 dates');
const timedInput = z.object({
  kind: z.literal('timed'),
  localStart: z.iso
    .datetime({ local: true, precision: -1 })
    .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    .refine((v) => calendarDate.safeParse(v.slice(0, 10)).success),
  timeZone: planInput.shape.timeZone.refine(
    (v) => !/^[+-]/.test(v),
    'Use a named time zone',
  ),
  durationMinutes: z.number().int().min(1).max(1440),
  disambiguation: z.enum(['reject', 'earlier', 'later']),
});
export const eventTimingInput = z.discriminatedUnion('kind', [
  allDayInput,
  timedInput,
]);
const timedResolved = timedInput
  .extend({
    // Response validation must not depend on the receiving browser's TZDB.
    timeZone: z.string().min(1).max(80),
    startAt: z.iso.datetime(),
    endAt: z.iso.datetime(),
  })
  .refine(
    (v) =>
      Date.parse(v.endAt) - Date.parse(v.startAt) === v.durationMinutes * 60000,
    'Stored interval must match duration',
  );
export const eventTimeSchema = z.discriminatedUnion('kind', [
  allDayInput,
  timedResolved,
]);
const content = {
  title: z.string().trim().min(1).max(80),
  description: z.string().max(4000),
  location: z.string().trim().max(200),
  category: z.enum(['activity', 'recovery', 'review', 'other']),
};
const common = {
  ...content,
  participantIds: z
    .array(z.uuid().transform((v) => v.toLowerCase()))
    .max(50)
    .refine((v) => new Set(v).size === v.length, 'Duplicate participant'),
};
export const eventInput = z.discriminatedUnion('kind', [
  allDayInput.safeExtend(common),
  timedInput.extend(common),
]);
const edit = {
  ...common,
  expectedVersion: z.number().int().positive(),
  archived: z.boolean(),
};
export const eventUpdate = z.discriminatedUnion('kind', [
  allDayInput.safeExtend(edit),
  timedInput.extend(edit),
]);
const metadata = {
  seriesId: z.uuid().nullable().optional(),
  occurrenceDate: z.iso.date().nullable().optional(),
  ...content,
  id: z.uuid(),
  workspaceId: z.uuid(),
  participants: z.array(z.object({ id: z.uuid(), name: z.string() })),
  archived: z.boolean(),
  version: z.number().int().positive(),
};
export const eventSchema = z.discriminatedUnion('kind', [
  allDayInput.safeExtend(metadata),
  timedResolved.safeExtend({
    ...metadata,
    display: z.object({
      timeZone: z.string().min(1).max(80),
      localStart: z.iso.datetime({ local: true, precision: -1 }),
      localEnd: z.iso.datetime({ local: true, precision: -1 }),
      startOffset: z.string().regex(/^[+-]\d{2}:\d{2}(:\d{2})?$/),
      endOffset: z.string().regex(/^[+-]\d{2}:\d{2}(:\d{2})?$/),
    }),
  }),
]);
export const calendarContext = z.object({
  timeZone: z.string(),
  asOf: calendarDate,
});
export const calendarLocation = z.strictObject({
  date: calendarDate,
  view: z.enum(['day', 'week', 'month']),
});
export const calendarDay = z.object({
  intervals: z.array(
    z.object({ startAt: z.iso.datetime(), endAt: z.iso.datetime() }),
  ),
  date: calendarDate,
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
});
export type CalendarDay = z.infer<typeof calendarDay>;
export type CalendarMode = z.infer<typeof calendarLocation>['view'];
export const dinnerSummary = z.object({
  date: calendarDate,
  kind: z.enum(['recipe', 'text', 'leftovers', 'out']),
  title: z.string().max(100),
});
export const handoffInput = z.strictObject({
  date: calendarDate,
  kind: z.enum(['dropoff', 'pickup']),
  assigneeId: z.uuid().nullable(),
  time: z
    .string()
    .regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/)
    .nullable(),
});
export const handoff = handoffInput.extend({ name: z.string().nullable() });
export type Handoff = z.infer<typeof handoff>;
export type HandoffInput = z.infer<typeof handoffInput>;
export const calendarView = z.object({
  handoffs: z.array(handoff).max(84).optional(),
  // Only live calendars include these links. Historical weekly snapshots stay unchanged.
  dinners: z.array(dinnerSummary).max(42).optional(),
  days: z.array(calendarDay).max(42),
  events: z.array(eventSchema),
  tasks: z.array(taskSchema),
  milestones: z.array(milestoneSchema),
  assignees: z.array(z.object({ id: z.uuid(), name: z.string() })),
  timeZone: z.string(),
  asOf: z.iso.date(),
  from: calendarDate,
  to: exclusiveDate,
});
export type EventTimingInput = z.infer<typeof eventTimingInput>;
export type EventTime = z.infer<typeof eventTimeSchema>;
export type EventInput = z.infer<typeof eventInput>;
export type CalendarEvent = z.infer<typeof eventSchema>;
export type CalendarQuery = z.infer<typeof calendarQuery>;
export type CalendarView = z.infer<typeof calendarView>;
