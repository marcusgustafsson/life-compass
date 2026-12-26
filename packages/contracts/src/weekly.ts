import { z } from 'zod';
import {
  calendarDate,
  calendarView,
  calendarDay,
  handoff,
  eventSchema,
} from './calendar';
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
// Annual input validation stays server-side; persisted response zones may be
// newer than a reader's browser timezone database, including in old snapshots.
const directionPlan = annualPlan.extend({
  timeZone: z.string().min(1).max(80),
});
export const guideStep = z.enum([
  'checkin',
  'calendar',
  'priorities',
  'responsibilities',
  'dinners',
  'groceries',
  'summary',
]);
const agreementText = z
  .string()
  .max(1000)
  .refine(
    (s) => !s.includes(String.fromCharCode(0)) && !/[\uD800-\uDFFF]/u.test(s),
  );
export const guideNotes = z
  .strictObject({
    needs: agreementText,
    together: agreementText,
    anticipation: agreementText,
    omit: agreementText,
    help: agreementText,
  })
  .partial();
export type GuideNotes = z.infer<typeof guideNotes>;
export const weeklyGuide = z.object({
  step: guideStep,
  notes: guideNotes.optional(),
  version: z.number().int().positive(),
});
export const weeklyGuideCommand = z
  .strictObject({
    step: guideStep,
    notes: guideNotes.optional(),
    expectedVersion: z.number().int().nonnegative().max(2_147_483_647),
  })
  .refine(
    (value) =>
      value.expectedVersion > 0 || (value.step === 'checkin' && !value.notes),
  );
export type WeeklyGuide = z.infer<typeof weeklyGuide>;
export type WeeklyGuideCommand = z.infer<typeof weeklyGuideCommand>;
export const weeklyView = z.object({
  handoffs: z.array(handoff).max(14).optional(),
  guide: weeklyGuide.nullable(),
  plan: weeklyPlanSchema.nullable(),
  contributions: z.array(weeklyContributionSchema).max(1000),
  compassChoices: z.array(compassItem).max(1000),
  goals: z.array(goalSchema).max(1000),
  directionPlans: z.array(directionPlan).max(2),
  schedule: calendarView,
  overlaps: weeklyOverlapSchema,
});
export type WeeklyContributionInput = z.infer<typeof weeklyContributionInput>;
export type WeeklyContribution = z.infer<typeof weeklyContributionSchema>;
export type WeeklyView = z.infer<typeof weeklyView>;

export const weeklyReviewInput = z.object({
  conclusion: note,
  nextSteps: note,
});
const versioned = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
});
export const weeklyReviewContext = z.object({
  asOf: calendarDate,
  timeZone: z.string().min(1).max(80),
  authorName: z.string().min(1).max(80),
  plan: versioned,
  priorities: z.array(weeklyPrioritySchema).max(7),
  compass: z.array(versioned).max(1000),
  goals: z
    .array(versioned.extend({ progress: goalSchema.shape.progress }))
    .max(1000),
  directionPlans: z.array(versioned).max(2),
  contributions: z.array(versioned).max(1000),
  tasks: z.array(versioned).max(1000),
  milestones: z.array(versioned).max(1000),
  events: z
    .array(
      versioned.extend({
        startDate: z.iso.date().nullable(),
        endDate: z.iso.date().nullable(),
        startAt: z.iso.datetime().nullable(),
        endAt: z.iso.datetime().nullable(),
        display: eventSchema.options[1].shape.display.nullable(),
      }),
    )
    .max(1000),
  days: z
    .array(
      calendarDay.extend({ intervals: calendarDay.shape.intervals.max(10) }),
    )
    .max(7),
});
export const weeklySnapshot = weeklyReviewInput.extend({
  plan: weeklyPlanSchema,
  compass: z.array(compassItem).max(1000),
  goals: z.array(goalSchema).max(1000),
  directionPlans: z.array(directionPlan).max(2),
  contributions: z.array(weeklyContributionSchema).max(1000),
  schedule: calendarView.omit({ assignees: true }),
  overlaps: weeklyOverlapSchema,
  asOf: calendarDate,
  timeZone: z.string().min(1).max(80),
});
export const weeklyReviewPreview = z.object({
  snapshot: weeklySnapshot,
  expectedContext: weeklyReviewContext,
});
export const weeklyReviewCreate = weeklyReviewInput.extend({
  requestId: uuid,
  expectedContext: weeklyReviewContext,
});
export const weeklyReviewSchema = z.object({
  id: z.uuid(),
  workspaceId: z.uuid(),
  planId: z.uuid(),
  weekStart: weekDate,
  revision: z.number().int().positive(),
  schemaVersion: z.literal(1),
  recordedAt: z.iso.datetime(),
  authorId: z.uuid(),
  authorName: z.string(),
  snapshot: weeklySnapshot,
});
export const weeklyReviewList = z.object({
  reviews: z.array(weeklyReviewSchema),
});
export type WeeklyReviewInput = z.infer<typeof weeklyReviewInput>;
export type WeeklyReviewCreate = z.infer<typeof weeklyReviewCreate>;
export type WeeklyReviewPreview = z.infer<typeof weeklyReviewPreview>;
export type WeeklyReview = z.infer<typeof weeklyReviewSchema>;
