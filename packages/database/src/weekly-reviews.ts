import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import {
  weeklyReviewInput,
  weeklyReviewCreate,
  weeklyReviewSchema,
  weeklyReviewPreview,
  weekDate,
  type WeeklyReviewInput,
  type WeeklyReviewCreate,
} from '@kompass/contracts/weekly';
import { withActor } from './groups';
import { readWeeklyProjection, readWeeklyPlan } from './weekly';
const columns =
  'r.id,r.workspace_id AS "workspaceId",r.plan_id AS "planId",p.week_start::text AS "weekStart",r.revision,r.schema_version AS "schemaVersion",r.recorded_at AS "recordedAt",r.author_id AS "authorId",r.recorded_name AS "authorName",r.snapshot';
async function readReviews(
  c: pg.PoolClient,
  w: string,
  selection: { id: string } | { planId: string },
) {
  const rows = (
    await c.query(
      `SELECT ${columns} FROM kompass.weekly_reviews r JOIN kompass.weekly_plans p ON p.workspace_id=r.workspace_id AND p.id=r.plan_id WHERE r.workspace_id=$1 AND ${'id' in selection ? 'r.id' : 'r.plan_id'}=$2 ORDER BY r.revision DESC`,
      [w, 'id' in selection ? selection.id : selection.planId],
    )
  ).rows;
  return rows.map((row) =>
    weeklyReviewSchema.parse({
      ...row,
      recordedAt: row.recordedAt.toISOString(),
    }),
  );
}
const versions = (rows: { id: string; version: number }[]) =>
  rows.map(({ id, version }) => ({ id, version }));
async function prepare(
  c: pg.PoolClient,
  actor: string,
  w: string,
  week: string,
  values: WeeklyReviewInput,
  instant: Date,
) {
  const input = weeklyReviewInput.parse(values);
  const view = await readWeeklyProjection(c, w, week, instant);
  if (!view.plan) throw new Error('NOT_FOUND');
  if (week > view.schedule.asOf) throw new Error('INVALID_INPUT');
  const goalIds = new Set([
    ...view.plan.priorities.map((p) => p.goalId),
    ...view.schedule.tasks.map((t) => t.goalId),
    ...view.schedule.milestones.map((m) => m.goalId),
  ]);
  const annualLinks = (
    await c.query(
      'SELECT goal_id FROM kompass.annual_plan_goals WHERE workspace_id=$1 AND plan_id=ANY($2::uuid[])',
      [w, view.directionPlans.map((plan) => plan.id)],
    )
  ).rows;
  for (const link of annualLinks) goalIds.add(link.goal_id);
  const goals = view.goals.filter((goal) => goalIds.has(goal.id));
  const compassIds = new Set([
    ...view.plan.priorities.flatMap((p) => [p.areaId, p.roleId, p.valueId]),
    ...goals.map((goal) => goal.areaId),
    ...view.schedule.tasks.map((t) => t.areaId),
    ...view.schedule.milestones.map((m) => m.areaId),
  ]);
  const compass = view.compassChoices.filter((item) => compassIds.has(item.id));
  const authorName = (
    await c.query('SELECT display_name FROM kompass.users WHERE id=$1', [actor])
  ).rows[0].display_name;
  const expectedContext = {
    asOf: view.schedule.asOf,
    timeZone: view.schedule.timeZone,
    authorName,
    plan: { id: view.plan.id, version: view.plan.version },
    priorities: view.plan.priorities,
    compass: versions(compass),
    goals: goals.map(({ id, version, progress }) => ({
      id,
      version,
      progress,
    })),
    directionPlans: versions(view.directionPlans),
    contributions: versions(view.contributions),
    tasks: versions(view.schedule.tasks),
    milestones: versions(view.schedule.milestones),
    events: view.schedule.events.map((event) => ({
      id: event.id,
      version: event.version,
      startDate: event.kind === 'all_day' ? event.startDate : null,
      endDate: event.kind === 'all_day' ? event.endDate : null,
      startAt: event.kind === 'timed' ? event.startAt : null,
      endAt: event.kind === 'timed' ? event.endAt : null,
      display: event.kind === 'timed' ? event.display : null,
    })),
    days: view.schedule.days,
  };
  return weeklyReviewPreview.parse({
    expectedContext,
    snapshot: {
      ...input,
      plan: view.plan,
      compass,
      goals,
      directionPlans: view.directionPlans,
      contributions: view.contributions,
      schedule: view.schedule,
      overlaps: view.overlaps,
      asOf: view.schedule.asOf,
      timeZone: view.schedule.timeZone,
    },
  });
}
export function createWeeklyReviewStore(pool: pg.Pool, now = () => new Date()) {
  return {
    list(actor: string, w: string, week: string) {
      weekDate.parse(week);
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const plan = await readWeeklyPlan(c, w, week);
        return {
          reviews: plan ? await readReviews(c, w, { planId: plan.id }) : [],
        };
      });
    },
    preview(actor: string, w: string, week: string, input: WeeklyReviewInput) {
      weekDate.parse(week);
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        return prepare(c, actor, w, week, input, now());
      });
    },
    capture(
      actor: string,
      w: string,
      week: string,
      values: WeeklyReviewCreate,
    ) {
      weekDate.parse(week);
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const input = weeklyReviewCreate.parse(values),
          payload = { ...input, week, actor };
        const previous = (
          await c.query(
            'SELECT review_id,payload FROM kompass.weekly_review_requests WHERE workspace_id=$1 AND request_id=$2',
            [w, input.requestId],
          )
        ).rows[0];
        if (previous) {
          if (!isDeepStrictEqual(previous.payload, payload))
            throw new Error('CONFLICT');
          return (await readReviews(c, w, { id: previous.review_id }))[0]!;
        }
        const prepared = await prepare(c, actor, w, week, input, now());
        if (!isDeepStrictEqual(prepared.expectedContext, input.expectedContext))
          throw new Error('PREVIEW_CHANGED');
        const planId = prepared.snapshot.plan.id;
        const revision = (
          await c.query(
            'SELECT coalesce(max(revision),0)+1 AS next FROM kompass.weekly_reviews WHERE workspace_id=$1 AND plan_id=$2',
            [w, planId],
          )
        ).rows[0].next;
        const row = (
          await c.query(
            'INSERT INTO kompass.weekly_reviews(workspace_id,plan_id,revision,schema_version,recorded_name,snapshot) VALUES($1,$2,$3,1,$4,$5) RETURNING id',
            [
              w,
              planId,
              revision,
              prepared.expectedContext.authorName,
              JSON.stringify(prepared.snapshot),
            ],
          )
        ).rows[0];
        await c.query(
          'INSERT INTO kompass.weekly_review_requests(workspace_id,request_id,review_id,payload) VALUES($1,$2,$3,$4)',
          [w, input.requestId, row.id, JSON.stringify(payload)],
        );
        return (await readReviews(c, w, { id: row.id }))[0]!;
      });
    },
  };
}
