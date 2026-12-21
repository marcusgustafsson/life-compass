import { z } from 'zod';
import {
  calendarDate,
  eventInput,
  eventTimeSchema,
  type EventInput,
} from './calendar';
import { priority } from './everyday';
const link = z
  .uuid()
  .transform((value) => value.toLowerCase())
  .nullable()
  .default(null);
export const taskTemplate = z.strictObject({
  title: z.string().trim().min(1).max(80),
  description: z.string().max(4000).default(''),
  plannedDate: calendarDate,
  dueDate: calendarDate.nullable().default(null),
  priority: priority.default('normal'),
  assigneeId: link,
  areaId: link,
  goalId: link,
  milestoneId: link,
  projectId: link,
  checklist: z
    .array(
      z
        .string()
        .trim()
        .min(1)
        .max(200)
        .refine(
          (value) => !/[\r\n]/.test(value),
          'Use a single-line checklist entry',
        ),
    )
    .max(30)
    .default([]),
});
export const recurrenceRule = z.strictObject({
  frequency: z.enum(['daily', 'weekly', 'monthly']),
  interval: z.number().int().min(1).max(12),
  until: calendarDate,
});
export function recurrenceAnchor(
  input:
    | { kind: 'task'; template: { plannedDate: string } }
    | { kind: 'event'; template: EventInput },
) {
  return input.kind === 'task'
    ? input.template.plannedDate
    : input.template.kind === 'all_day'
      ? input.template.startDate
      : input.template.localStart.slice(0, 10);
}
export const recurrenceInput = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('task'),
      template: taskTemplate,
      rule: recurrenceRule,
    }),
    z.strictObject({
      kind: z.literal('event'),
      template: eventInput,
      rule: recurrenceRule,
    }),
  ])
  .refine((input) => {
    const start = recurrenceAnchor(input),
      days =
        (Date.parse(input.rule.until + 'T00:00:00Z') -
          Date.parse(start + 'T00:00:00Z')) /
        86400000;
    return days >= 0 && days < 366;
  }, 'A series requires an ordered horizon of1–366 civil dates');
export type RecurrenceInput = z.infer<typeof recurrenceInput>;
export type TaskTemplate = z.infer<typeof taskTemplate>;
// Persisted templates are DTOs: do not ask an older browser to validate a new
// server-supported IANA zone while reading an existing series.
const eventTemplateDto = z.discriminatedUnion('kind', [
  eventInput.options[0],
  eventInput.options[1].safeExtend({ timeZone: z.string().min(1).max(80) }),
]);
const metadata = {
  id: z.uuid(),
  workspaceId: z.uuid(),
  generation: z.number().int().positive(),
  version: z.number().int().positive(),
  stoppedFrom: calendarDate.nullable(),
  rule: recurrenceRule,
};
export const seriesSchema = z.discriminatedUnion('kind', [
  z.object({ ...metadata, kind: z.literal('task'), template: taskTemplate }),
  z.object({
    ...metadata,
    kind: z.literal('event'),
    template: eventTemplateDto,
  }),
]);
export const recurrencePreview = z.object({
  kind: z.enum(['task', 'event']),
  asOf: calendarDate,
  timeZone: z.string(),
  occurrences: z
    .array(
      z.object({
        date: calendarDate,
        dueDate: calendarDate.nullable(),
        time: eventTimeSchema.nullable(),
      }),
    )
    .max(366),
  skipped: z
    .array(
      z.object({
        candidate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        reason: z.enum(['missing_month_day', 'nonexistent_time']),
      }),
    )
    .max(366),
});
export const recurrenceCreate = z.object({
  requestId: z.uuid().transform((v) => v.toLowerCase()),
  input: recurrenceInput,
  expectedPreview: recurrencePreview,
});
export const recurrenceList = z.object({
  asOf: calendarDate,
  timeZone: z.string(),
  series: z.array(seriesSchema),
});
export type RecurrencePreview = z.infer<typeof recurrencePreview>;
export type RecurrenceCreate = z.infer<typeof recurrenceCreate>;
export type Series = z.infer<typeof seriesSchema>;

export const recurrenceChangeInput = z.object({
  expectedVersion: z.number().int().positive(),
  from: calendarDate,
  input: recurrenceInput.nullable(),
});
const childSnapshot = z.object({
  id: z.uuid(),
  date: calendarDate,
  version: z.number().int().positive(),
});
export const recurrenceChangePreview = recurrencePreview.extend({
  seriesId: z.uuid(),
  version: z.number().int().positive(),
  from: calendarDate,
  cancel: z.array(childSnapshot).max(1000),
  preserved: z
    .array(
      childSnapshot.extend({ reason: z.enum(['past', 'completed', 'edited']) }),
    )
    .max(1000),
});
export const recurrenceChange = recurrenceChangeInput.extend({
  requestId: z.uuid().transform((v) => v.toLowerCase()),
  expectedPreview: recurrenceChangePreview,
});
export type RecurrenceChangeInput = z.infer<typeof recurrenceChangeInput>;
export type RecurrenceChangePreview = z.infer<typeof recurrenceChangePreview>;
export type RecurrenceChange = z.infer<typeof recurrenceChange>;
