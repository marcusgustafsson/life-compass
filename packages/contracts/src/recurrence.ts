import { z } from 'zod';
import { calendarDate, eventInput, type EventInput } from './calendar';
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
