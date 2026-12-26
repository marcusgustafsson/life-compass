import type pg from 'pg';
import type {
  Template,
  Project,
  Task,
  ProjectInput,
  ProjectUpdate,
  TaskInput,
} from '@kompass/contracts/everyday';
import { withActor } from './groups';
import {
  requireWorkspace,
  workspaceAssignees,
  readCompassItems,
} from './planning';
import { expectVersion, activeArea, readGoals } from './annual';
import { readMilestones } from './milestones';
import { localDate } from './annual-metrics';
const projectColumns =
  'id,workspace_id AS "workspaceId",title,description,outcome,purpose,notes,decisions,next_step AS "nextStep",area_id AS "areaId",goal_id AS "goalId",assignee_id AS "assigneeId",assignee_name AS "assigneeName",status,start_date::text AS "startDate",target_date::text AS "targetDate",archived,version';
const taskColumns = `(SELECT series_id FROM kompass.recurrence_occurrences o WHERE o.workspace_id=tasks.workspace_id AND o.task_id=tasks.id) AS "seriesId",(SELECT scheduled_date::text FROM kompass.recurrence_occurrences o WHERE o.workspace_id=tasks.workspace_id AND o.task_id=tasks.id) AS "occurrenceDate",id,workspace_id AS "workspaceId",title,description,due_date::text AS "dueDate",planned_date::text AS "plannedDate",priority,assignee_id AS "assigneeId",assignee_name AS "assigneeName",area_id AS "areaId",goal_id AS "goalId",milestone_id AS "milestoneId",project_id AS "projectId",parent_id AS "parentId",status,completed_at AS "completedAt",checklist,archived,version`;
export async function readProjects(
  c: pg.PoolClient,
  w: string,
): Promise<Project[]> {
  return (
    await c.query(
      `SELECT ${projectColumns} FROM kompass.projects WHERE workspace_id=$1 ORDER BY title,id`,
      [w],
    )
  ).rows;
}
export async function readTasks(
  c: pg.PoolClient,
  w: string,
  range?: { from: string; to: string },
): Promise<Task[]> {
  return (
    await c.query(
      `SELECT ${taskColumns} FROM kompass.tasks WHERE workspace_id=$1 ${range ? 'AND NOT archived AND planned_date >= $2::date AND planned_date < $3::date' : ''} ORDER BY due_date NULLS LAST,title,id ${range ? 'LIMIT 1001' : ''}`,
      range ? [w, range.from, range.to] : [w],
    )
  ).rows.map((t) => ({
    ...t,
    completedAt: t.completedAt?.toISOString() ?? null,
  }));
}
export async function readTemplates(
  c: pg.PoolClient,
  w: string,
): Promise<Template[]> {
  return (
    await c.query(
      'SELECT id,workspace_id AS "workspaceId",title,entries,archived,version FROM kompass.checklist_templates WHERE workspace_id=$1 ORDER BY title,id',
      [w],
    )
  ).rows;
}
function projectProgress(tasks: Task[], projects: Project[]) {
  return projects.map((p) => {
    const linked = tasks.filter((t) => t.projectId === p.id && !t.archived);
    return {
      id: p.id,
      title: p.title,
      status: p.status,
      completed: linked.filter((t) => t.status === 'completed').length,
      eligible: linked.filter((t) => t.status !== 'paused').length,
      paused: linked.filter((t) => t.status === 'paused').length,
    };
  });
}
async function settings(c: pg.PoolClient, w: string) {
  await requireWorkspace(c, w);
  return (
    await c.query(
      'SELECT time_zone AS "timeZone" FROM kompass.workspaces WHERE id=$1',
      [w],
    )
  ).rows[0] as { timeZone: string };
}
async function assignment(
  c: pg.PoolClient,
  w: string,
  id: string | null,
  old: { assigneeId: string | null; assigneeName: string | null } | null,
) {
  if (old && old.assigneeId === id) return old.assigneeName;
  const member = id
    ? (await workspaceAssignees(c, w)).find((m) => m.id === id)
    : null;
  if (id && !member) throw new Error('INVALID_INPUT');
  return member?.name ?? null;
}
async function activeLink(
  c: pg.PoolClient,
  w: string,
  table: 'goals' | 'projects' | 'milestones',
  id: string | null,
  old?: string | null,
) {
  if (
    id &&
    id !== old &&
    !(
      await c.query(
        `SELECT id FROM kompass.${table} WHERE workspace_id=$1 AND id=$2 AND NOT archived`,
        [w, id],
      )
    ).rowCount
  )
    throw new Error('INVALID_INPUT');
}
async function write(
  c: pg.PoolClient,
  w: string,
  table: 'projects' | 'tasks',
  fields: Record<string, unknown>,
  id?: string,
  archived = false,
) {
  // Only internal, fixed column names enter this helper. Values are parameters.
  const names = Object.keys(fields),
    values = [w, ...Object.values(fields)];
  const statement = id
    ? `UPDATE kompass.${table} SET ${names.map((n, i) => n + '=$' + (i + 2)).join(',')},archived=$${values.length + 1},version=version+1 WHERE workspace_id=$1 AND id=$${values.length + 2} RETURNING id`
    : `INSERT INTO kompass.${table}(workspace_id,${names.join(',')}) VALUES(${values.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING id`;
  return (await c.query(statement, id ? [...values, archived, id] : values))
    .rows[0].id as string;
}
async function shoppingHighlight(c: pg.PoolClient, w: string, asOf: string) {
  const row = (
    await c.query<{
      week: string;
      title: string;
      assigneeId: string | null;
      assigneeName: string | null;
      plannedDate: string | null;
    }>(
      `SELECT s.week_start::text AS week,t.title,t.assignee_id AS "assigneeId",
       t.assignee_name AS "assigneeName",t.planned_date::text AS "plannedDate"
     FROM kompass.shopping_tasks s JOIN kompass.tasks t ON (t.workspace_id,t.id)=(s.workspace_id,s.task_id)
     WHERE s.workspace_id=$1 AND NOT t.archived AND t.status NOT IN ('completed','paused')
     ORDER BY CASE WHEN t.planned_date >= $2::date THEN 0 ELSE 1 END,
       abs(coalesce(t.planned_date,s.week_start)-$2::date),s.week_start LIMIT 1`,
      [w, asOf],
    )
  ).rows[0];
  if (!row) return null;
  const { assigneeId, ...trip } = row;
  const former =
    assigneeId !== null &&
    !(await workspaceAssignees(c, w)).some((m) => m.id === assigneeId);
  return { ...trip, former };
}
export function createEverydayStore(pool: pg.Pool, now = () => new Date()) {
  return {
    settings(actor: string, w: string, timeZone?: string) {
      return withActor(pool, actor, async (c) => {
        if (timeZone !== undefined) {
          await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
          await c.query(
            'UPDATE kompass.workspaces SET time_zone=$2 WHERE id=$1',
            [w, timeZone],
          );
        }
        return settings(c, w);
      });
    },
    projects(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        return { projects: await readProjects(c, w) };
      });
    },
    tasks(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const { timeZone } = await settings(c, w);
        return {
          tasks: await readTasks(c, w),
          timeZone,
          asOf: localDate(now(), timeZone),
        };
      });
    },
    summary(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const { timeZone } = await settings(c, w),
          asOf = localDate(now(), timeZone),
          tasks = (await readTasks(c, w)).filter((t) => !t.archived),
          open = tasks.filter(
            (t) => t.status !== 'completed' && t.status !== 'paused',
          );
        return {
          timeZone,
          asOf,
          shopping: await shoppingHighlight(c, w, asOf),
          inbox: tasks.filter((t) => t.status === 'inbox').length,
          open: open.length,
          attention: open.filter((t) => t.dueDate && t.dueDate < asOf).length,
          projects: projectProgress(
            tasks,
            (await readProjects(c, w)).filter((p) => !p.archived),
          ),
        };
      });
    },
    view(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const { timeZone } = await settings(c, w),
          tasks = await readTasks(c, w),
          projects = await readProjects(c, w);
        return {
          tasks,
          projects,
          projectProgress: projectProgress(tasks, projects),
          templates: await readTemplates(c, w),
          goals: await readGoals(c, w),
          areas: await readCompassItems(c, w),
          milestones: await readMilestones(c, w),
          assignees: await workspaceAssignees(c, w),
          timeZone,
          asOf: localDate(now(), timeZone),
        };
      });
    },
    saveProject(
      actor: string,
      w: string,
      input: ProjectInput | ProjectUpdate,
      id?: string,
      expected?: number,
      archived = false,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const old = id
          ? ((await readProjects(c, w)).find((x) => x.id === id) ?? null)
          : null;
        if (id) expectVersion(old, expected!);
        if (!old || old.areaId !== input.areaId)
          await activeArea(c, w, input.areaId);
        await activeLink(c, w, 'goals', input.goalId, old?.goalId);
        const assigneeName = await assignment(c, w, input.assigneeId, old);
        const saved = await write(
          c,
          w,
          'projects',
          {
            title: input.title,
            description: input.description,
            outcome: input.outcome,
            purpose: input.purpose ?? old?.purpose ?? '',
            notes: input.notes ?? old?.notes ?? '',
            decisions: input.decisions ?? old?.decisions ?? '',
            next_step: input.nextStep ?? old?.nextStep ?? '',
            area_id: input.areaId,
            goal_id: input.goalId,
            assignee_id: input.assigneeId,
            assignee_name: assigneeName,
            status: input.status,
            start_date: input.startDate,
            target_date: input.targetDate,
          },
          id,
          archived,
        );
        return (await readProjects(c, w)).find((x) => x.id === saved)!;
      });
    },
    saveTask(
      actor: string,
      w: string,
      input: TaskInput,
      id?: string,
      expected?: number,
      archived = false,
    ) {
      return withActor(pool, actor, (c) =>
        saveTaskInTransaction(c, w, input, id, expected, archived, now),
      );
    },
  };
}

export async function readTask(
  c: pg.PoolClient,
  w: string,
  id: string,
): Promise<Task | null> {
  const row = (
    await c.query(
      `SELECT ${taskColumns} FROM kompass.tasks WHERE workspace_id=$1 AND id=$2`,
      [w, id],
    )
  ).rows[0];
  return row
    ? { ...row, completedAt: row.completedAt?.toISOString() ?? null }
    : null;
}
export async function validateTaskReferences(
  c: pg.PoolClient,
  w: string,
  input: Pick<
    TaskInput,
    'areaId' | 'goalId' | 'projectId' | 'milestoneId' | 'assigneeId'
  >,
  old: Task | null = null,
) {
  if (!old || old.areaId !== input.areaId) await activeArea(c, w, input.areaId);
  await activeLink(c, w, 'goals', input.goalId, old?.goalId);
  await activeLink(c, w, 'projects', input.projectId, old?.projectId);
  await activeLink(c, w, 'milestones', input.milestoneId, old?.milestoneId);

  return assignment(c, w, input.assigneeId, old);
}
export async function saveTaskInTransaction(
  c: pg.PoolClient,
  w: string,
  input: TaskInput,
  id?: string,
  expected?: number,
  archived = false,
  now = () => new Date(),
) {
  await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
  const old = id ? await readTask(c, w, id) : null;
  if (id) expectVersion(old, expected!);
  if (input.parentId) {
    const tasks = await readTasks(c, w);
    const parent = tasks.find((t) => t.id === input.parentId);
    if (
      !parent ||
      parent.id === id ||
      parent.parentId ||
      (parent.archived && old?.parentId !== parent.id) ||
      (id && tasks.some((t) => t.parentId === id))
    )
      throw new Error('INVALID_INPUT');
  }
  const assigneeName = await validateTaskReferences(c, w, input, old),
    completedAt =
      input.status === 'completed'
        ? (old?.completedAt ?? now().toISOString())
        : null;
  const saved = await write(
    c,
    w,
    'tasks',
    {
      title: input.title,
      description: input.description,
      due_date: input.dueDate,
      planned_date: input.plannedDate,
      priority: input.priority,
      assignee_id: input.assigneeId,
      assignee_name: assigneeName,
      area_id: input.areaId,
      goal_id: input.goalId,
      milestone_id: input.milestoneId,
      project_id: input.projectId,
      parent_id: input.parentId,
      status: input.status,
      completed_at: completedAt,
      checklist: JSON.stringify(input.checklist),
    },
    id,
    archived,
  );
  return (await readTask(c, w, saved))!;
}
