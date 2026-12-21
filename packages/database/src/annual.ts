import { appendGoalEvent } from './goal-history';
import type pg from 'pg';
import type { PlanInput, GoalInput } from '@kompass/contracts/annual';
import { withActor } from './groups';
import { requireWorkspace, workspaceAssignees } from './planning';
import { milestoneProgress, numericProgress } from './annual-metrics';
const planColumns =
  'id,workspace_id AS "workspaceId",year,time_zone AS "timeZone",vision,theme,priorities,more,less,quarters,version';
const goalColumns =
  'id,workspace_id AS "workspaceId",type,title,description,motivation,progress_note AS "progressNote",area_id AS "areaId",status,baseline::text,current::text,target::text,unit,archived,version,start_date::text AS "startDate",target_date::text AS "targetDate",assignee_id AS "assigneeId",assignee_name AS "assigneeName",currency,period_start::text AS "periodStart",period_end::text AS "periodEnd",current_count AS "currentCount",target_count AS "targetCount"';
export async function readPlan(c: pg.PoolClient, w: string, year: number) {
  return (
    (
      await c.query(
        `SELECT ${planColumns} FROM kompass.annual_plans WHERE workspace_id=$1 AND year=$2`,
        [w, year],
      )
    ).rows[0] ?? null
  );
}
export async function readGoals(c: pg.PoolClient, w: string, planId?: string) {
  const rows = (
    await c.query(
      `SELECT ${goalColumns} FROM kompass.goals g WHERE workspace_id=$1 ${planId ? 'AND EXISTS(SELECT 1 FROM kompass.annual_plan_goals l WHERE l.workspace_id=g.workspace_id AND l.goal_id=g.id AND l.plan_id=$2)' : ''} ORDER BY title,id`,
      planId ? [w, planId] : [w],
    )
  ).rows;
  const milestones = (
    await c.query(
      'SELECT goal_id,status,archived FROM kompass.milestones WHERE workspace_id=$1 AND goal_id IS NOT NULL',
      [w],
    )
  ).rows;
  return rows.map((g) => ({
    ...g,
    ...(g.type === 'financial'
      ? {
          baseline: g.baseline.slice(0, -1),
          current: g.current.slice(0, -1),
          target: g.target.slice(0, -1),
        }
      : {}),
    progress:
      g.type === 'milestone'
        ? milestoneProgress(milestones.filter((m) => m.goal_id === g.id))
        : {
            percent:
              g.type === 'numeric' || g.type === 'financial'
                ? numericProgress(g.baseline, g.current, g.target)
                : g.type === 'frequency'
                  ? Math.min(
                      100,
                      Math.round((g.currentCount / g.targetCount) * 1000) / 10,
                    )
                  : null,
          },
  }));
}
export async function activeArea(
  c: pg.PoolClient,
  w: string,
  id: string | null,
) {
  if (
    id &&
    !(
      await c.query(
        "SELECT id FROM kompass.compass_items WHERE workspace_id=$1 AND id=$2 AND kind='area' AND NOT archived",
        [w, id],
      )
    ).rowCount
  )
    throw new Error('INVALID_INPUT');
}
export async function bumpPlan(c: pg.PoolClient, w: string, id: string) {
  await c.query(
    'UPDATE kompass.annual_plans SET version=version+1 WHERE workspace_id=$1 AND id=$2',
    [w, id],
  );
}
export function expectVersion(
  row: { version: number } | null,
  expected: number,
) {
  if (!row) throw new Error('NOT_FOUND');
  if (row.version !== expected) throw new Error('CONFLICT');
}
export function createAnnualStore(pool: pg.Pool) {
  return {
    summary(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        const plans = (
          await c.query(
            `SELECT p.year,p.time_zone AS "timeZone",p.theme,
   (SELECT jsonb_build_object('completed',count(*) FILTER(WHERE status='completed'),'eligible',count(*) FILTER(WHERE status<>'paused'),'paused',count(*) FILTER(WHERE status='paused')) FROM kompass.milestones m WHERE m.workspace_id=p.workspace_id AND m.plan_id=p.id AND NOT archived) AS counts,
   (SELECT jsonb_build_object('periodStart',period_start::text,'periodEnd',period_end::text,'recordedAt',to_char(recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'revision',revision) FROM kompass.annual_reviews r WHERE r.workspace_id=p.workspace_id AND r.plan_id=p.id ORDER BY recorded_at DESC,id LIMIT 1) AS "lastReview"
   FROM kompass.annual_plans p WHERE workspace_id=$1 ORDER BY year DESC`,
            [w],
          )
        ).rows;
        return {
          plans: plans.map((p) => ({
            year: p.year,
            timeZone: p.timeZone,
            theme: p.theme,
            lastReview: p.lastReview,
            progress: {
              ...p.counts,
              percent: p.counts.eligible
                ? Math.round((p.counts.completed / p.counts.eligible) * 1000) /
                  10
                : null,
            },
          })),
        };
      });
    },

    read(actor: string, w: string, year: number) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        const plan = await readPlan(c, w, year);
        return { plan, goals: plan ? await readGoals(c, w, plan.id) : [] };
      });
    },
    goals(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        return { goals: await readGoals(c, w) };
      });
    },
    savePlan(
      actor: string,
      w: string,
      year: number,
      input: PlanInput,
      expected?: number,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const old = await readPlan(c, w, year);
        if (expected === undefined) {
          if (old) throw new Error('CONFLICT');
        } else expectVersion(old, expected);
        const values = [
          w,
          year,
          input.timeZone,
          input.vision,
          input.theme,
          input.priorities,
          input.more,
          input.less,
          JSON.stringify(input.quarters),
        ];
        return (
          await c.query(
            expected === undefined
              ? `INSERT INTO kompass.annual_plans(workspace_id,year,time_zone,vision,theme,priorities,more,less,quarters) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${planColumns}`
              : `UPDATE kompass.annual_plans SET time_zone=$3,vision=$4,theme=$5,priorities=$6,more=$7,less=$8,quarters=$9,version=version+1 WHERE workspace_id=$1 AND year=$2 RETURNING ${planColumns}`,
            values,
          )
        ).rows[0];
      });
    },
    saveGoal(
      actor: string,
      w: string,
      input: GoalInput,
      id?: string,
      expected?: number,
      archived = false,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const old = id
          ? (
              await c.query(
                'SELECT version,area_id,assignee_id,assignee_name FROM kompass.goals WHERE workspace_id=$1 AND id=$2',
                [w, id],
              )
            ).rows[0]
          : null;
        if (id) expectVersion(old, expected!);
        if (!old || old.area_id !== input.areaId)
          await activeArea(c, w, input.areaId);
        let assigneeName = old?.assignee_name ?? null;
        if (!old || old.assignee_id !== (input.assigneeId ?? null)) {
          const member = input.assigneeId
            ? (await workspaceAssignees(c, w)).find(
                (x) => x.id === input.assigneeId,
              )
            : null;
          if (input.assigneeId && !member) throw new Error('INVALID_INPUT');
          assigneeName = member?.name ?? null;
        }
        const values = [
          w,
          input.type,
          input.title,
          input.description,
          input.motivation,
          input.progressNote,
          input.areaId,
          input.status,
          input.baseline,
          input.current,
          input.target,
          input.unit,
          input.startDate ?? null,
          input.targetDate ?? null,
          input.assigneeId ?? null,
          assigneeName,
          input.currency ?? null,
          input.periodStart ?? null,
          input.periodEnd ?? null,
          input.currentCount ?? null,
          input.targetCount ?? null,
        ];
        const saved = (
          await c.query(
            id
              ? `UPDATE kompass.goals SET type=$2,title=$3,description=$4,motivation=$5,progress_note=$6,area_id=$7,status=$8,baseline=$9,current=$10,target=$11,unit=$12,start_date=$13,target_date=$14,assignee_id=$15,assignee_name=$16,currency=$17,period_start=$18,period_end=$19,current_count=$20,target_count=$21,archived=$22,version=version+1 WHERE workspace_id=$1 AND id=$23 RETURNING id`
              : `INSERT INTO kompass.goals(workspace_id,type,title,description,motivation,progress_note,area_id,status,baseline,current,target,unit,start_date,target_date,assignee_id,assignee_name,currency,period_start,period_end,current_count,target_count) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21) RETURNING id`,
            id ? [...values, archived, id] : values,
          )
        ).rows[0];
        if (id)
          await c.query(
            'UPDATE kompass.annual_plans p SET version=version+1 WHERE workspace_id=$1 AND EXISTS(SELECT 1 FROM kompass.annual_plan_goals l WHERE l.workspace_id=p.workspace_id AND l.plan_id=p.id AND l.goal_id=$2)',
            [w, id],
          );
        const result = (await readGoals(c, w)).find((g) => g.id === saved.id)!;
        await appendGoalEvent(
          c,
          w,
          result,
          id ? 'updated' : 'created',
          input.updateReason ?? '',
        );
        return result;
      });
    },
    link(
      actor: string,
      w: string,
      year: number,
      goalId: string,
      attached: boolean,
      expected: number,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const plan = await readPlan(c, w, year);
        expectVersion(plan, expected);
        if (attached) {
          if (
            !(
              await c.query(
                'SELECT id FROM kompass.goals WHERE workspace_id=$1 AND id=$2 AND NOT archived',
                [w, goalId],
              )
            ).rowCount
          )
            throw new Error('INVALID_INPUT');
          await c.query(
            'INSERT INTO kompass.annual_plan_goals(workspace_id,plan_id,goal_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
            [w, plan.id, goalId],
          );
        } else
          await c.query(
            'DELETE FROM kompass.annual_plan_goals WHERE workspace_id=$1 AND plan_id=$2 AND goal_id=$3',
            [w, plan.id, goalId],
          );
        await bumpPlan(c, w, plan.id);
        return await readPlan(c, w, year);
      });
    },
  };
}
