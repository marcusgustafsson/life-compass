import { z } from 'zod';
import { calendarDate, calendarView } from './calendar';
import { compassItem } from './planning';
import { annualPlan, goalSchema } from './annual';

const shiftDate = (date: string, days: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000)
    .toISOString()
    .slice(0, 10);

export const weekDate = calendarDate.refine(
  (date) =>
    new Date(date + 'T00:00:00Z').getUTCDay() === 1 &&
    shiftDate(date, 6) <= '2200-12-31',
  'Use a supported complete Monday-start week',
);
export function normalizeWeek(date: string) {
  calendarDate.parse(date);
  const day = new Date(date + 'T00:00:00Z').getUTCDay();
  return weekDate.parse(shiftDate(date, -((day + 6) % 7)));
}
export function weekRange(date: string) {
  const from = weekDate.parse(date);
  return {
    from,
    toExclusive: shiftDate(from, 7),
    lastDate: shiftDate(from, 6),
  };
}

const uuid = z.uuid().transform((id) => id.toLowerCase());
const note = z.string().max(4000);
export const weeklyPriorityInput = z.object({
  id: uuid,
  title: z.string().trim().min(1).max(80),
  why: note,
  areaId: uuid.nullable(),
  roleId: uuid.nullable(),
  valueId: uuid.nullable(),
  goalId: uuid.nullable(),
});
const priorities = z
  .array(weeklyPriorityInput)
  .max(7)
  .refine(
    (rows) => new Set(rows.map(({ id }) => id)).size === rows.length,
    'Duplicate priority',
  );
export const weeklyPlanInput = z.object({
  expectedVersion: z.number().int().nonnegative(),
  reflection: note,
  focus: note,
  recovery: note,
  priorities,
});
export const weeklyPrioritySchema = weeklyPriorityInput.extend({
  areaTitle: z.string().nullable(),
  roleTitle: z.string().nullable(),
  valueTitle: z.string().nullable(),
  goalTitle: z.string().nullable(),
});
export const weeklyPlanSchema = weeklyPlanInput
  .omit({ expectedVersion: true })
  .extend({
    id: z.uuid(),
    workspaceId: z.uuid(),
    weekStart: weekDate,
    version: z.number().int().positive(),
    priorities: z.array(weeklyPrioritySchema).max(7),
  });
export const weeklyOverlapSchema = z.object({
  total: z.number().int().nonnegative(),
  pairs: z
    .array(
      z.object({
        firstId: z.uuid(),
        secondId: z.uuid(),
        intervals: z.array(
          z.object({ startAt: z.iso.datetime(), endAt: z.iso.datetime() }),
        ),
      }),
    )
    .max(50),
});
export type WeeklyPlanInput = z.infer<typeof weeklyPlanInput>;
export type WeeklyPriority = z.infer<typeof weeklyPrioritySchema>;
export type WeeklyPlan = z.infer<typeof weeklyPlanSchema>;
export type WeeklyOverlaps = z.infer<typeof weeklyOverlapSchema>;

export const weeklyContributionInput = z.object({
  body: note,
  expectedVersion: z.number().int().nonnegative(),
});
export const weeklyContributionSchema = z.object({
  id: z.uuid(),
  planId: z.uuid(),
  authorId: z.uuid(),
  authorName: z.string(),
  body: note,
  version: z.number().int().positive(),
});
export const weeklyContext = z.object({
  asOf: calendarDate,
  timeZone: z.string(),
  currentWeek: weekDate,
});
export const weeklyView = z.object({
  plan: weeklyPlanSchema.nullable(),
  contributions: z.array(weeklyContributionSchema).max(1000),
  compassChoices: z.array(compassItem).max(1000),
  goals: z.array(goalSchema).max(1000),
  directionPlans: z.array(annualPlan).max(2),
  schedule: calendarView,
  overlaps: weeklyOverlapSchema,
});
export type WeeklyContributionInput = z.infer<typeof weeklyContributionInput>;
export type WeeklyContribution = z.infer<typeof weeklyContributionSchema>;
export type WeeklyView = z.infer<typeof weeklyView>;
