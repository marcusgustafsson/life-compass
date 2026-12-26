import { readHandoffs } from './handoffs';
import type pg from 'pg';
import {
  weeklyGuide,
  weeklyGuideCommand,
  type WeeklyGuideCommand,
  weeklyPlanInput,
  weeklyPlanSchema,
  weeklyContributionSchema,
  weeklyView,
  weekDate,
  weekRange,
  normalizeWeek,
  type WeeklyPlanInput,
  type WeeklyContributionInput,
  type WeeklyPlan,
} from '@kompass/contracts/weekly';
import { withActor } from './groups';
import { readCompassItems } from './planning';
import { readGoals, readPlan } from './annual';
import { localDate } from './annual-metrics';
import { readCalendarProjection } from './calendar';
import { weeklyOverlaps } from './weekly-projection';
const planColumns =
  'id,workspace_id AS "workspaceId",week_start::text AS "weekStart",reflection,focus,recovery,version';
const contributionColumns =
  'id,plan_id AS "planId",author_id AS "authorId",recorded_name AS "authorName",body,version';
export async function readWeeklyPlan(
  c: pg.PoolClient,
  w: string,
  week: string,
): Promise<WeeklyPlan | null> {
  const plan = (
    await c.query(
      `SELECT ${planColumns} FROM kompass.weekly_plans WHERE workspace_id=$1 AND week_start=$2`,
      [w, week],
    )
  ).rows[0];
  if (!plan) return null;
  const priorities = (
    await c.query(
      `SELECT p.id,p.title,p.why,p.area_id AS "areaId",p.role_id AS "roleId",p.value_id AS "valueId",p.goal_id AS "goalId",a.title AS "areaTitle",r.title AS "roleTitle",v.title AS "valueTitle",g.title AS "goalTitle"
    FROM kompass.weekly_priorities p
    LEFT JOIN kompass.compass_items a ON a.workspace_id=p.workspace_id AND a.id=p.area_id
    LEFT JOIN kompass.compass_items r ON r.workspace_id=p.workspace_id AND r.id=p.role_id
    LEFT JOIN kompass.compass_items v ON v.workspace_id=p.workspace_id AND v.id=p.value_id
    LEFT JOIN kompass.goals g ON g.workspace_id=p.workspace_id AND g.id=p.goal_id
    WHERE p.workspace_id=$1 AND p.plan_id=$2 ORDER BY p.position,p.id`,
      [w, plan.id],
    )
  ).rows;
  return weeklyPlanSchema.parse({ ...plan, priorities });
}
export async function readWeeklyContributions(
  c: pg.PoolClient,
  w: string,
  planId: string,
) {
  const rows = (
    await c.query(
      `SELECT ${contributionColumns} FROM kompass.weekly_contributions WHERE workspace_id=$1 AND plan_id=$2 ORDER BY author_id LIMIT 1001`,
      [w, planId],
    )
  ).rows;
  if (rows.length > 1000) throw new Error('RANGE_TOO_LARGE');
  return rows.map((row) => weeklyContributionSchema.parse(row));
}
// Caller holds lock_content_workspace throughout the complete projection.
export async function readWeeklyProjection(
  c: pg.PoolClient,
  w: string,
  week: string,
  instant: Date,
) {
  const range = weekRange(week);
  const plan = await readWeeklyPlan(c, w, week);
  const schedule = await readCalendarProjection(
    c,
    w,
    { from: range.from, to: range.toExclusive },
    instant,
  );
  schedule.events = schedule.events.filter((event) => !event.archived);
  const compassChoices = await readCompassItems(c, w),
    goals = await readGoals(c, w);
  if (compassChoices.length > 1000 || goals.length > 1000)
    throw new Error('RANGE_TOO_LARGE');
  const years = [
    ...new Set([
      Number(range.from.slice(0, 4)),
      Number(range.lastDate.slice(0, 4)),
    ]),
  ];
  const directionPlans = [];
  for (const year of years) {
    const direction = await readPlan(c, w, year);
    if (direction) directionPlans.push(direction);
  }
  return weeklyView.parse({
    guide: null,
    plan,
    schedule,
    compassChoices,
    goals,
    directionPlans,
    contributions: plan ? await readWeeklyContributions(c, w, plan.id) : [],
    overlaps: weeklyOverlaps(
      schedule.events,
      schedule.days.flatMap((day) => day.intervals),
    ),
  });
}
async function validateLinks(
  c: pg.PoolClient,
  w: string,
  input: WeeklyPlanInput,
  previous: WeeklyPlan | null,
) {
  const items = await readCompassItems(c, w),
    goals = await readGoals(c, w);
  for (const priority of input.priorities) {
    const old = previous?.priorities.find((row) => row.id === priority.id);
    for (const [field, kind] of [
      ['areaId', 'area'],
      ['roleId', 'role'],
      ['valueId', 'value'],
    ] as const) {
      const id = priority[field];
      if (
        id &&
        id !== old?.[field] &&
        !items.some(
          (item) => item.id === id && item.kind === kind && !item.archived,
        )
      )
        throw new Error('INVALID_INPUT');
    }
    if (
      priority.goalId &&
      priority.goalId !== old?.goalId &&
      !goals.some((goal) => goal.id === priority.goalId && !goal.archived)
    )
      throw new Error('INVALID_INPUT');
  }
}
function parseGuide(row: pg.QueryResultRow) {
  return weeklyGuide.parse(
    row.notes == null ? { step: row.step, version: row.version } : row,
  );
}
export function createWeeklyStore(pool: pg.Pool, now = () => new Date()) {
  return {
    context(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        const row = (
          await c.query(
            'SELECT time_zone FROM kompass.workspaces WHERE id=$1',
            [w],
          )
        ).rows[0];
        if (!row) throw new Error('NOT_FOUND');
        const asOf = localDate(now(), row.time_zone);
        return {
          asOf,
          timeZone: row.time_zone,
          currentWeek: normalizeWeek(asOf),
        };
      });
    },
    read(actor: string, w: string, week: string) {
      weekDate.parse(week);
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const view = await readWeeklyProjection(c, w, week, now());
        if (view.plan) {
          const result = await c.query(
            'SELECT step,version,notes FROM kompass.weekly_guides WHERE workspace_id=$1 AND plan_id=$2',
            [w, view.plan.id],
          );
          if (result.rows.length) view.guide = parseGuide(result.rows[0]);
        }
        // Live household logistics are independent of historical reviews.
        view.handoffs = await readHandoffs(
          c,
          w,
          week,
          weekRange(week).toExclusive,
        );
        return view;
      });
    },
    guide(actor: string, w: string, week: string, values: WeeklyGuideCommand) {
      weekDate.parse(week);
      const { step, expectedVersion, notes } = weeklyGuideCommand.parse(values);
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const group = await c.query(
          "SELECT 1 FROM kompass.workspaces WHERE id=$1 AND kind='group'",
          [w],
        );
        if (!group.rowCount) throw new Error('NOT_FOUND');
        // An explicit start creates an empty plan only if none exists.
        if (!expectedVersion)
          await c.query(
            "INSERT INTO kompass.weekly_plans(workspace_id,week_start,reflection,focus,recovery) VALUES($1,$2,'','','') ON CONFLICT(workspace_id,week_start) DO NOTHING",
            [w, week],
          );
        const result =
          expectedVersion === 0
            ? await c.query(
                `INSERT INTO kompass.weekly_guides(workspace_id,plan_id)
             SELECT workspace_id,id FROM kompass.weekly_plans WHERE workspace_id=$1 AND week_start=$2
             ON CONFLICT DO NOTHING RETURNING step,version`,
                [w, week],
              )
            : await c.query(
                `UPDATE kompass.weekly_guides g SET step=$3,version=g.version+1,notes=coalesce($5::jsonb,g.notes),
           notes_version=CASE WHEN $5::jsonb IS NOT NULL AND $5::jsonb IS DISTINCT FROM g.notes THEN g.version+1 ELSE g.notes_version END FROM kompass.weekly_plans p
           WHERE (g.workspace_id,g.plan_id)=(p.workspace_id,p.id) AND p.workspace_id=$1 AND p.week_start=$2 AND g.version=$4
           RETURNING g.step,g.version,g.notes`,
                [w, week, step, expectedVersion, notes ?? null],
              );
        if (!result.rowCount) throw new Error('CONFLICT');
        return parseGuide(result.rows[0]);
      });
    },
    save(actor: string, w: string, week: string, values: WeeklyPlanInput) {
      weekDate.parse(week);
      const input = weeklyPlanInput.parse(values);
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const old = await readWeeklyPlan(c, w, week);
        if ((old?.version ?? 0) !== input.expectedVersion)
          throw new Error('CONFLICT');
        await validateLinks(c, w, input, old);
        const plan = (
          await c.query(
            old
              ? `UPDATE kompass.weekly_plans SET reflection=$3,focus=$4,recovery=$5,version=version+1 WHERE workspace_id=$1 AND week_start=$2 RETURNING id`
              : `INSERT INTO kompass.weekly_plans(workspace_id,week_start,reflection,focus,recovery) VALUES($1,$2,$3,$4,$5) RETURNING id`,
            [w, week, input.reflection, input.focus, input.recovery],
          )
        ).rows[0];
        await c.query(
          'DELETE FROM kompass.weekly_priorities WHERE workspace_id=$1 AND plan_id=$2 AND id<>ALL($3::uuid[])',
          [w, plan.id, input.priorities.map(({ id }) => id)],
        );
        const retained = new Set(old?.priorities.map(({ id }) => id));
        for (const [position, priority] of input.priorities.entries()) {
          const params = [
            w,
            plan.id,
            priority.id,
            position,
            priority.title,
            priority.why,
            priority.areaId,
            priority.roleId,
            priority.valueId,
            priority.goalId,
          ];
          await c.query(
            retained.has(priority.id)
              ? 'UPDATE kompass.weekly_priorities SET position=$4,title=$5,why=$6,area_id=$7,role_id=$8,value_id=$9,goal_id=$10 WHERE workspace_id=$1 AND plan_id=$2 AND id=$3'
              : 'INSERT INTO kompass.weekly_priorities(workspace_id,plan_id,id,position,title,why,area_id,role_id,value_id,goal_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
            params,
          );
        }
        return (await readWeeklyPlan(c, w, week))!;
      });
    },
    contribute(
      actor: string,
      w: string,
      week: string,
      input: WeeklyContributionInput,
    ) {
      weekDate.parse(week);
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const plan = await readWeeklyPlan(c, w, week);
        if (!plan) throw new Error('NOT_FOUND');
        const old = (await readWeeklyContributions(c, w, plan.id)).find(
          (row) => row.authorId === actor,
        );
        if ((old?.version ?? 0) !== input.expectedVersion)
          throw new Error('CONFLICT');
        const authorName = (
          await c.query('SELECT display_name FROM kompass.users WHERE id=$1', [
            actor,
          ])
        ).rows[0].display_name;
        const row = (
          await c.query(
            old
              ? `UPDATE kompass.weekly_contributions SET recorded_name=$3,body=$4,version=version+1 WHERE workspace_id=$1 AND plan_id=$2 AND author_id=kompass.actor_id() RETURNING ${contributionColumns}`
              : `INSERT INTO kompass.weekly_contributions(workspace_id,plan_id,recorded_name,body) VALUES($1,$2,$3,$4) RETURNING ${contributionColumns}`,
            [w, plan.id, authorName, input.body],
          )
        ).rows[0];
        return weeklyContributionSchema.parse(row);
      });
    },
  };
}
