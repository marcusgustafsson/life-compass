import type pg from 'pg';
import type { MilestoneInput, AnnualPlan } from '@kompass/contracts/annual';
import { withActor } from './groups';
import { requireWorkspace } from './planning';
import { readPlan, activeArea, expectVersion } from './annual';
import { localDate, milestoneProgress, isOverdue } from './annual-metrics';
const columns =
  'id,workspace_id AS "workspaceId",plan_id AS "planId",title,description,success_definition AS "successDefinition",target_date::text AS "targetDate",area_id AS "areaId",goal_id AS "goalId",assignee_id AS "assigneeId",assignee_name AS "assigneeName",status,completed_at AS "completedAt",archived,version';
export async function readMilestones(
  c: pg.PoolClient,
  w: string,
  planId: string,
) {
  return (
    await c.query(
      `SELECT ${columns} FROM kompass.milestones WHERE workspace_id=$1 AND plan_id=$2 ORDER BY target_date,id`,
      [w, planId],
    )
  ).rows.map((m) => ({
    ...m,
    completedAt: m.completedAt?.toISOString() ?? null,
  }));
}
export async function assignees(c: pg.PoolClient, w: string) {
  const workspace = (
    await c.query(
      'SELECT group_id,owner_id FROM kompass.workspaces WHERE id=$1',
      [w],
    )
  ).rows[0];
  if (!workspace) throw new Error('NOT_FOUND');
  return workspace.group_id
    ? (
        await c.query(
          'SELECT user_id AS id,display_name AS name FROM kompass.group_member_names($1)',
          [workspace.group_id],
        )
      ).rows
    : (
        await c.query(
          'SELECT id,display_name AS name FROM kompass.users WHERE id=$1',
          [workspace.owner_id],
        )
      ).rows;
}
export async function milestoneProjection(
  c: pg.PoolClient,
  w: string,
  plan: AnnualPlan,
  instant: Date,
) {
  const rows = await readMilestones(c, w, plan.id),
    asOf = localDate(instant, plan.timeZone);
  return {
    milestones: rows.map((m) => ({ ...m, overdue: isOverdue(m, asOf) })),
    asOf,
    progress: milestoneProgress(rows),
    quarters: [1, 2, 3, 4].map((quarter) => ({
      quarter,
      ...milestoneProgress(
        rows.filter(
          (m) => Math.ceil(Number(m.targetDate.slice(5, 7)) / 3) === quarter,
        ),
      ),
    })),
    assignees: await assignees(c, w),
  };
}
export function createMilestoneStore(pool: pg.Pool, now = () => new Date()) {
  return {
    list(actor: string, w: string, year: number) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        const plan = await readPlan(c, w, year);
        if (!plan) throw new Error('NOT_FOUND');
        return milestoneProjection(c, w, plan, now());
      });
    },
    save(
      actor: string,
      w: string,
      year: number,
      input: MilestoneInput,
      id?: string,
      expected?: number,
      archived = false,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const plan = await readPlan(c, w, year);
        if (!plan) throw new Error('NOT_FOUND');
        const old = id
          ? ((await readMilestones(c, w, plan.id)).find((x) => x.id === id) ??
            null)
          : null;
        if (id) expectVersion(old, expected!);
        if (Number(input.targetDate.slice(0, 4)) !== year)
          throw new Error('INVALID_INPUT');
        if (!old || old.areaId !== input.areaId)
          await activeArea(c, w, input.areaId);
        if (
          input.goalId &&
          (!old || old.goalId !== input.goalId) &&
          !(
            await c.query(
              'SELECT id FROM kompass.goals WHERE workspace_id=$1 AND id=$2 AND NOT archived',
              [w, input.goalId],
            )
          ).rowCount
        )
          throw new Error('INVALID_INPUT');
        let assigneeName = old?.assigneeName ?? null;
        if (!old || old.assigneeId !== input.assigneeId) {
          const member = input.assigneeId
            ? (await assignees(c, w)).find((x) => x.id === input.assigneeId)
            : null;
          if (input.assigneeId && !member) throw new Error('INVALID_INPUT');
          assigneeName = member?.name ?? null;
        }
        const completedAt =
          input.status === 'completed'
            ? (old?.completedAt ?? now().toISOString())
            : null;
        const values = [
          w,
          plan.id,
          year,
          input.title,
          input.description,
          input.successDefinition,
          input.targetDate,
          input.areaId,
          input.goalId,
          input.assigneeId,
          assigneeName,
          input.status,
          completedAt,
        ];
        const saved = (
          await c.query(
            id
              ? `UPDATE kompass.milestones SET title=$4,description=$5,success_definition=$6,target_date=$7,area_id=$8,goal_id=$9,assignee_id=$10,assignee_name=$11,status=$12,completed_at=$13,archived=$14,version=version+1 WHERE workspace_id=$1 AND plan_id=$2 AND plan_year=$3 AND id=$15 RETURNING id`
              : `INSERT INTO kompass.milestones(workspace_id,plan_id,plan_year,title,description,success_definition,target_date,area_id,goal_id,assignee_id,assignee_name,status,completed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
            id ? [...values, archived, id] : values,
          )
        ).rows[0];
        await c.query(
          'UPDATE kompass.annual_plans p SET version=version+1 WHERE workspace_id=$1 AND (id=$2 OR EXISTS(SELECT 1 FROM kompass.annual_plan_goals l WHERE l.workspace_id=p.workspace_id AND l.plan_id=p.id AND l.goal_id=ANY($3::uuid[])))',
          [w, plan.id, [input.goalId, old?.goalId].filter(Boolean)],
        );
        return (await readMilestones(c, w, plan.id)).find(
          (x) => x.id === saved.id,
        )!;
      });
    },
  };
}
