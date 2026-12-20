import type pg from 'pg';
import type {
  ReviewInput,
  ContributionInput,
  PeriodType,
} from '@kompass/contracts/annual';
import { withActor } from './groups';
import { requireWorkspace } from './planning';
import { readPlan, readGoals, expectVersion, bumpPlan } from './annual';
import { readMilestones } from './milestones';
import { localDate } from './annual-metrics';
export function periodBounds(year: number, type: PeriodType, index: number) {
  const month =
      type === 'annual'
        ? 1
        : type === 'quarterly'
          ? (index - 1) * 3 + 1
          : index,
    length = type === 'annual' ? 12 : type === 'quarterly' ? 3 : 1;
  return {
    start: `${year}-${String(month).padStart(2, '0')}-01`,
    end: new Date(Date.UTC(year, month + length - 1, 0))
      .toISOString()
      .slice(0, 10),
  };
}
const contributionColumns =
  'id,plan_id AS "planId",period_type AS "periodType",period_index AS "periodIndex",author_id AS "authorId",author_name AS "authorName",body,version';
const reviewColumns =
  'id,period_type AS "periodType",period_index AS "periodIndex",period_start::text AS "periodStart",period_end::text AS "periodEnd",recorded_at AS "recordedAt",revision,author_id AS "authorId",author_name AS "authorName",schema_version AS "schemaVersion",snapshot';
export async function contributions(
  c: pg.PoolClient,
  w: string,
  planId: string,
) {
  return (
    await c.query(
      `SELECT ${contributionColumns} FROM kompass.annual_contributions WHERE workspace_id=$1 AND plan_id=$2 ORDER BY period_type,period_index,author_id`,
      [w, planId],
    )
  ).rows;
}
export async function reviews(c: pg.PoolClient, w: string, planId: string) {
  return (
    await c.query(
      `SELECT ${reviewColumns} FROM kompass.annual_reviews WHERE workspace_id=$1 AND plan_id=$2 ORDER BY recorded_at DESC,id`,
      [w, planId],
    )
  ).rows.map((r) => ({ ...r, recordedAt: r.recordedAt.toISOString() }));
}
async function authorName(c: pg.PoolClient, actor: string) {
  return (
    await c.query('SELECT display_name FROM kompass.users WHERE id=$1', [actor])
  ).rows[0].display_name as string;
}
export function createAnnualReviewStore(pool: pg.Pool) {
  return {
    list(actor: string, w: string, year: number) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        const plan = await readPlan(c, w, year);
        if (!plan) throw new Error('NOT_FOUND');
        return {
          reviews: await reviews(c, w, plan.id),
          contributions: await contributions(c, w, plan.id),
        };
      });
    },
    contribute(
      actor: string,
      w: string,
      year: number,
      input: ContributionInput,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const plan = await readPlan(c, w, year);
        if (!plan) throw new Error('NOT_FOUND');
        const old = (await contributions(c, w, plan.id)).find(
          (x) =>
            x.authorId === actor &&
            x.periodType === input.periodType &&
            x.periodIndex === input.periodIndex,
        );
        if ((old?.version ?? 0) !== input.expectedVersion)
          throw new Error('CONFLICT');
        const params = [
          w,
          plan.id,
          input.periodType,
          input.periodIndex,
          await authorName(c, actor),
          input.body,
        ];
        const row = (
          await c.query(
            old
              ? `UPDATE kompass.annual_contributions SET author_name=$5,body=$6,version=version+1 WHERE workspace_id=$1 AND plan_id=$2 AND period_type=$3 AND period_index=$4 AND author_id=kompass.actor_id() RETURNING ${contributionColumns}`
              : `INSERT INTO kompass.annual_contributions(workspace_id,plan_id,period_type,period_index,author_name,body) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${contributionColumns}`,
            params,
          )
        ).rows[0];
        await bumpPlan(c, w, plan.id);
        return row;
      });
    },
    capture(actor: string, w: string, year: number, input: ReviewInput) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const plan = await readPlan(c, w, year);
        expectVersion(plan, input.expectedPlanVersion);
        const bounds = periodBounds(year, input.periodType, input.periodIndex),
          snapshot = {
            plan,
            goals: await readGoals(c, w, plan.id),
            milestones: await readMilestones(c, w, plan.id),
            contributions: (await contributions(c, w, plan.id)).filter(
              (x) =>
                x.periodType === input.periodType &&
                x.periodIndex === input.periodIndex,
            ),
            conclusion: input.conclusion,
            nextSteps: input.nextSteps,
            asOf: localDate(new Date(), plan.timeZone),
          };
        const revision = (
          await c.query(
            'SELECT coalesce(max(revision),0)+1 AS next FROM kompass.annual_reviews WHERE workspace_id=$1 AND plan_id=$2 AND period_type=$3 AND period_index=$4',
            [w, plan.id, input.periodType, input.periodIndex],
          )
        ).rows[0].next;
        const row = (
          await c.query(
            `INSERT INTO kompass.annual_reviews(workspace_id,plan_id,period_type,period_index,period_start,period_end,revision,author_name,schema_version,snapshot) VALUES($1,$2,$3,$4,$5,$6,$7,$8,1,$9) RETURNING ${reviewColumns}`,
            [
              w,
              plan.id,
              input.periodType,
              input.periodIndex,
              bounds.start,
              bounds.end,
              revision,
              await authorName(c, actor),
              JSON.stringify(snapshot),
            ],
          )
        ).rows[0];
        return { ...row, recordedAt: row.recordedAt.toISOString() };
      });
    },
  };
}
