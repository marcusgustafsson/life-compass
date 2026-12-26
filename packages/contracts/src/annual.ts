import { compassItem } from './planning';
import { z } from 'zod';
export const year = z.number().int().min(1900).max(2200);
export const yearParams = z.object({
  id: z.uuid(),
  year: z.string().regex(/^(19[0-9]{2}|20[0-9]{2}|21[0-9]{2}|2200)$/),
});
export const goalParams = z.object({ id: z.uuid(), goalId: z.uuid() });
const text = z.string().max(4000);
export const quarter = z.object({
  quarter: z.number().int().min(1).max(4),
  theme: text,
  priorities: text,
});
export const planInput = z.object({
  timeZone: z
    .string()
    .min(1)
    .max(80)
    .refine((v) => {
      try {
        new Intl.DateTimeFormat('sv-SE', { timeZone: v });
        return true;
      } catch {
        return false;
      }
    }, 'Invalid time zone'),
  vision: text,
  theme: text,
  priorities: text,
  more: text,
  less: text,
  quarters: z
    .array(quarter)
    .length(4)
    .refine(
      (v) => new Set(v.map((q) => q.quarter)).size === 4,
      'Duplicate quarter',
    ),
});
export const planUpdate = planInput.extend({
  expectedVersion: z.number().int().positive(),
});
export const annualPlan = planInput.extend({
  id: z.uuid(),
  workspaceId: z.uuid(),
  year,
  version: z.number().int().positive(),
});
export const goalType = z.enum([
  'qualitative',
  'numeric',
  'milestone',
  'financial',
  'frequency',
]);
export const status = z.enum([
  'planned',
  'in_progress',
  'needs_attention',
  'completed',
  'paused',
]);
export const decimal = z
  .string()
  .regex(/^-?(?:0|[1-9][0-9]{0,12})(?:\.[0-9]{1,3})?$/);
function scaled(v: string) {
  const [a, b = ''] = v.split('.');
  return BigInt(a! + b.padEnd(3, '0'));
}
const goalFields = z.object({
  type: goalType,
  title: z.string().trim().min(1).max(80),
  description: text,
  motivation: text,
  progressNote: text,
  areaId: z.uuid().nullable(),
  status,
  baseline: decimal.nullable(),
  current: decimal.nullable(),
  target: decimal.nullable(),
  unit: z.string().max(80),
});
const goalExtras = {
  startDate: z.iso.date().nullable().optional(),
  targetDate: z.iso.date().nullable().optional(),
  assigneeId: z.uuid().nullable().optional(),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable()
    .optional(),
  periodStart: z.iso.date().nullable().optional(),
  periodEnd: z.iso.date().nullable().optional(),
  currentCount: z.number().int().min(0).max(1000000000).nullable().optional(),
  targetCount: z.number().int().min(1).max(1000000000).nullable().optional(),
};
const liveGoalFields = goalFields.extend({
  ...goalExtras,
  updateReason: z.string().max(2000).optional(),
});
const validGoal = (v: z.infer<typeof liveGoalFields>) => {
  if (v.startDate && v.targetDate && v.targetDate < v.startDate) return false;
  const numeric = v.type === 'numeric' || v.type === 'financial';
  if (numeric) {
    if (
      v.baseline === null ||
      v.current === null ||
      v.target === null ||
      scaled(v.baseline) === scaled(v.target)
    )
      return false;
  } else if (
    v.baseline !== null ||
    v.current !== null ||
    v.target !== null ||
    v.unit !== ''
  )
    return false;
  if (v.type === 'financial') {
    if (
      !v.currency ||
      v.unit !== '' ||
      [v.baseline, v.current, v.target].some(
        (n) => !/^-?(?:0|[1-9][0-9]{0,12})(?:\.[0-9]{1,2})?$/.test(n!),
      )
    )
      return false;
  } else if (v.currency != null) return false;
  if (v.type === 'frequency')
    return (
      !!v.periodStart &&
      !!v.periodEnd &&
      v.periodEnd >= v.periodStart &&
      v.currentCount != null &&
      v.targetCount != null
    );
  return (
    v.periodStart == null &&
    v.periodEnd == null &&
    v.currentCount == null &&
    v.targetCount == null
  );
};
export const goalInput = liveGoalFields.refine(
  validGoal,
  'Fields must match goal type',
);
export const goalUpdate = liveGoalFields
  .extend({
    archived: z.boolean(),
    expectedVersion: z.number().int().positive(),
  })
  .refine(validGoal, 'Fields must match goal type');
export const goalSchema = goalFields.extend({
  ...goalExtras,
  assigneeName: z.string().nullable().optional(),
  id: z.uuid(),
  workspaceId: z.uuid(),
  archived: z.boolean(),
  version: z.number().int().positive(),
  progress: z.object({
    percent: z.number().min(0).max(100).nullable(),
    completed: z.number().int().nonnegative().optional(),
    eligible: z.number().int().nonnegative().optional(),
    paused: z.number().int().nonnegative().optional(),
  }),
});
export const goalsSchema = z.object({ goals: z.array(goalSchema) });
export const annualRead = z.object({
  plan: annualPlan.nullable(),
  goals: z.array(goalSchema),
});
export const goalLinkInput = z.object({
  goalId: z.uuid(),
  attached: z.boolean(),
  expectedVersion: z.number().int().positive(),
});
export type AnnualPlan = z.infer<typeof annualPlan>;
export type PlanInput = z.infer<typeof planInput>;
export type GoalInput = z.infer<typeof goalInput>;
export type Goal = z.infer<typeof goalSchema>;

export const milestoneInput = z.object({
  title: z.string().trim().min(1).max(80),
  description: text,
  successDefinition: text,
  targetDate: z.iso.date(),
  areaId: z.uuid().nullable(),
  goalId: z.uuid().nullable(),
  assigneeId: z.uuid().nullable(),
  status,
});
export const milestoneUpdate = milestoneInput.extend({
  archived: z.boolean(),
  expectedVersion: z.number().int().positive(),
});
export const milestoneParams = yearParams.extend({ milestoneId: z.uuid() });
export const milestoneSchema = milestoneInput.extend({
  id: z.uuid(),
  workspaceId: z.uuid(),
  planId: z.uuid(),
  assigneeName: z.string().nullable(),
  completedAt: z.iso.datetime().nullable(),
  archived: z.boolean(),
  version: z.number().int().positive(),
});
export const progressSchema = z.object({
  completed: z.number().int().nonnegative(),
  eligible: z.number().int().nonnegative(),
  paused: z.number().int().nonnegative(),
  percent: z.number().nullable(),
});
export const milestonesRead = z.object({
  milestones: z.array(milestoneSchema.extend({ overdue: z.boolean() })),
  asOf: z.iso.date(),
  progress: progressSchema,
  quarters: z.array(progressSchema.extend({ quarter: z.number() })),
  assignees: z.array(z.object({ id: z.uuid(), name: z.string() })),
});
export type MilestoneInput = z.infer<typeof milestoneInput>;
export type Milestone = z.infer<typeof milestoneSchema>;

export const periodType = z.enum(['monthly', 'quarterly', 'annual']);
const periodFields = z.object({
  periodType,
  periodIndex: z.number().int().min(1).max(12),
});
const validPeriod = (p: z.infer<typeof periodFields>) =>
  p.periodIndex <=
  (p.periodType === 'monthly' ? 12 : p.periodType === 'quarterly' ? 4 : 1);
export const contributionInput = periodFields
  .extend({ body: text, expectedVersion: z.number().int().nonnegative() })
  .refine(validPeriod, 'Invalid period');
export const reviewInput = periodFields
  .extend({
    expectedPlanVersion: z.number().int().positive(),
    conclusion: text,
    nextSteps: text,
  })
  .refine(validPeriod, 'Invalid period');
export const contributionSchema = periodFields.extend({
  id: z.uuid(),
  planId: z.uuid(),
  authorId: z.uuid(),
  authorName: z.string(),
  body: z.string(),
  version: z.number().int().positive(),
});
export const reviewSchema = periodFields.extend({
  id: z.uuid(),
  periodStart: z.iso.date(),
  periodEnd: z.iso.date(),
  recordedAt: z.iso.datetime(),
  revision: z.number().int().positive(),
  authorId: z.uuid(),
  authorName: z.string(),
  schemaVersion: z.literal(1),
  snapshot: z.object({
    plan: annualPlan,
    goals: z.array(goalSchema),
    milestones: z.array(milestoneSchema),
    contributions: z.array(contributionSchema),
    conclusion: z.string(),
    nextSteps: z.string(),
    asOf: z.iso.date(),
  }),
});
export const reviewsRead = z.object({
  reviews: z.array(reviewSchema),
  contributions: z.array(contributionSchema),
});
export type Contribution = z.infer<typeof contributionSchema>;
export type AnnualReview = z.infer<typeof reviewSchema>;
export type PeriodType = z.infer<typeof periodType>;
export type ReviewInput = z.infer<typeof reviewInput>;
export type ContributionInput = z.infer<typeof contributionInput>;

export const annualSummary = z.object({
  plans: z.array(
    z.object({
      year,
      timeZone: z.string(),
      theme: z.string(),
      progress: progressSchema,
      lastReview: z
        .object({
          periodStart: z.iso.date(),
          periodEnd: z.iso.date(),
          recordedAt: z.iso.datetime(),
          revision: z.number().int().positive(),
        })
        .nullable(),
    }),
  ),
});

export const familyKind = z.enum([
  'tradition',
  'experience',
  'holiday',
  'together',
  'children',
]);
export const familyOccasion = z.object({
  eventId: z.uuid(),
  title: z.string(),
  kind: familyKind,
  startDate: z.iso.date(),
  lastDate: z.iso.date(),
});
export type FamilyOccasion = z.infer<typeof familyOccasion>;
export const annualView = annualRead.extend({
  recurringEvents: z.array(familyOccasion.omit({ kind: true })).optional(),
  familyEvents: z.array(familyOccasion).optional(),
  assignees: z.array(z.object({ id: z.uuid(), name: z.string() })),
  allGoals: z.array(goalSchema),
  areas: z.array(compassItem),
  milestoneData: milestonesRead.nullable(),
  reviewData: reviewsRead,
});
export type AnnualView = z.infer<typeof annualView>;
