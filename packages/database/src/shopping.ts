import type pg from 'pg';
import { createHash } from 'node:crypto';
import {
  foodDashboard,
  grocery,
  recipeContent,
  shoppingList,
  shoppingCommand,
  type Grocery,
  type ShoppingCommand,
  type ShoppingList,
} from '@kompass/contracts/food';
import { requirements, type Dinner } from '@kompass/contracts/portions';
import { localDate } from './annual-metrics';
import { weekDate, normalizeWeek } from '@kompass/contracts/weekly';
import { readDinners } from './meal-read';
import { withActor } from './groups';
import { readTask, saveTaskInTransaction } from './everyday';
import { workspaceAssignees } from './planning';
import { taskInput } from '@kompass/contracts/everyday';

type Client = pg.PoolClient;
type Mark = {
  item_key: string;
  requirement: string;
  state: 'home' | 'purchased' | 'open' | 'cleared';
  revision: string;
};
const digest = (...parts: unknown[]) =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex');
async function marks(c: Client, w: string, week: string) {
  return (
    await c.query<Mark>(
      'SELECT item_key,requirement,state,revision FROM kompass.shopping_marks WHERE workspace_id=$1 AND week_start=$2',
      [w, week],
    )
  ).rows;
}
async function project(c: Client, w: string, week: string) {
  const dinners = await readDinners(c, w, week);
  const inputs: Dinner[] = [...dinners];
  const records = (
    await c.query(
      `SELECT a.*,v.content FROM kompass.shopping_additions a LEFT JOIN kompass.meal_recipe_versions v
 ON (v.workspace_id,v.recipe_id,v.version)=(a.workspace_id,a.recipe_id,a.recipe_version)
 WHERE a.workspace_id=$1 AND a.week_start=$2 ORDER BY a.id LIMIT 501`,
      [w, week],
    )
  ).rows;
  let count = 0;
  const additions: ShoppingList['additions'] = [];
  for (const a of records) {
    const source = {
      additionId: a.id,
      revision: a.revision,
      date: '',
      recipeId: a.recipe_id,
      recipeVersion: a.recipe_version,
    };
    const base = { id: a.id, revision: a.revision, servings: a.servings };
    if (a.recipe_id) {
      const snapshot = recipeContent.parse(a.content);
      inputs.push({
        ...source,
        origin: 'recipe',
        servings: a.servings,
        snapshot,
      });
      additions.push({ ...base, title: snapshot.title, item: null });
      count += snapshot.ingredients.length;
    } else {
      const item = grocery.parse({
        name: a.name,
        category: a.category,
        quantity: a.quantity,
        unit: a.unit,
        ...(a.shopping_name ? { shoppingName: a.shopping_name } : {}),
      });
      inputs.push({
        ...source,
        origin: 'manual',
        servings: 1,
        snapshot: {
          title: '',
          servings: 1,
          ingredients: [
            { ...item, note: '', preparation: '', optional: false },
          ],
        },
      });
      additions.push({ ...base, title: item.name, item });
      count++;
    }
  }
  if (count > 500) throw new Error('RANGE_TOO_LARGE');
  const rows = requirements(inputs).map(({ key, signature, ...row }) => ({
    ...row,
    id: digest(w.toLowerCase(), week, key),
    requirement: digest(signature),
  }));
  return { rows, additions, dinners };
}
// Compare exact requirements inside every transaction changing their sources.
// A change followed by a reversal must not resurrect an earlier completion.
export async function reconcileShopping(c: Client, w: string, week: string) {
  const saved = await marks(c, w, week);

  const { rows } = await project(c, w, week);
  const current = new Map(rows.map((r) => [r.id, r.requirement]));
  const previous = new Map(saved.map((m) => [m.item_key, m.requirement]));
  const reset = rows.filter((r) => previous.get(r.id) !== r.requirement);
  const stale = saved.filter((m) => current.get(m.item_key) !== m.requirement);
  if (stale.length)
    await c.query(
      'DELETE FROM kompass.shopping_marks WHERE workspace_id=$1 AND week_start=$2 AND item_key=ANY($3::text[])',
      [w, week, stale.map((m) => m.item_key)],
    );
  if (reset.length)
    await c.query(
      `INSERT INTO kompass.shopping_marks(workspace_id,week_start,item_key,requirement,state)
  SELECT $1,$2,k,q,'open' FROM unnest($3::text[],$4::text[]) t(k,q)`,
      [w, week, reset.map((r) => r.id), reset.map((r) => r.requirement)],
    );
}
export async function readShoppingItems(c: Client, w: string, week: string) {
  const { rows, additions, dinners } = await project(c, w, week);
  const states = new Map((await marks(c, w, week)).map((m) => [m.item_key, m]));
  const items = rows.flatMap((row) => {
    const saved = states.get(row.id);
    const active = saved?.requirement === row.requirement ? saved : undefined;
    if (active?.state === 'cleared') return [];
    return [
      {
        ...row,
        status: active?.state ?? 'open',
        revision: digest(
          row.id,
          row.requirement,
          active?.revision,
          row.sources.map((s) => s.revision),
        ),
      },
    ];
  });
  return { items, additions, dinners };
}
export async function linkedTask(c: Client, w: string, week: string) {
  const link = (
    await c.query<{ task_id: string }>(
      'SELECT task_id FROM kompass.shopping_tasks WHERE workspace_id=$1 AND week_start=$2',
      [w, week],
    )
  ).rows[0];
  return link ? readTask(c, w, link.task_id) : null;
}
async function response(c: Client, w: string, week: string) {
  return shoppingList.parse({
    ...(await readShoppingItems(c, w, week)),
    task: await linkedTask(c, w, week),
    assignees: await workspaceAssignees(c, w),
  });
}
async function assign(
  c: Client,
  w: string,
  week: string,
  cmd: Extract<ShoppingCommand, { action: 'assign' }>,
) {
  const current = await linkedTask(c, w, week);
  if (
    (current?.version ?? null) !== cmd.expectedVersion ||
    current?.archived ||
    current?.status === 'completed'
  )
    throw new Error('CONFLICT');
  // Task edits can retain a historical assignee. Scheduling a trip requires a current member.
  if (!(await workspaceAssignees(c, w)).some((m) => m.id === cmd.assigneeId))
    throw new Error('INVALID_INPUT');
  const input = taskInput.parse({
    ...(current ?? { title: 'Handla mat', status: 'planned' }),
    plannedDate: cmd.plannedDate,
    assigneeId: cmd.assigneeId,
  });
  const task = await saveTaskInTransaction(
    c,
    w,
    input,
    current?.id,
    current?.version,
  );
  if (!current)
    await c.query(
      'INSERT INTO kompass.shopping_tasks(workspace_id,week_start,task_id) VALUES($1,$2,$3)',
      [w, week, task.id],
    );
}
async function insertManual(
  c: Client,
  w: string,
  week: string,
  id: string,
  item: Grocery,
) {
  await c.query(
    `INSERT INTO kompass.shopping_additions(workspace_id,week_start,id,name,category,quantity,unit,shopping_name)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      w,
      week,
      id,
      item.name,
      item.category,
      item.quantity,
      item.unit,
      item.shoppingName ?? null,
    ],
  );
}
async function apply(c: Client, w: string, week: string, cmd: ShoppingCommand) {
  if (cmd.action === 'assign') return assign(c, w, week, cmd);
  if (cmd.action === 'mark' || cmd.action === 'clear') {
    const current = await readShoppingItems(c, w, week);
    const byId = new Map(current.items.map((i) => [i.id, i]));
    const targets = cmd.action === 'clear' ? cmd.purchased : [cmd];
    const keys = targets.map((t) => t.id);
    if (new Set(keys).size !== keys.length) throw new Error('INVALID_INPUT');
    const quantities = targets.map((t) => {
      const item = byId.get(t.id);
      if (
        !item ||
        item.revision !== t.expected ||
        (cmd.action === 'clear' && item.status !== 'purchased')
      )
        throw new Error('CONFLICT');
      return item.requirement;
    });
    await c.query(
      'DELETE FROM kompass.shopping_marks WHERE workspace_id=$1 AND week_start=$2 AND item_key=ANY($3::text[])',
      [w, week, keys],
    );
    await c.query(
      `INSERT INTO kompass.shopping_marks(workspace_id,week_start,item_key,requirement,state)
 SELECT $1,$2,k,q,$5 FROM unnest($3::text[],$4::text[]) t(k,q)`,
      [
        w,
        week,
        keys,
        quantities,
        cmd.action === 'clear' ? 'cleared' : cmd.status,
      ],
    );
    return;
  }
  if (cmd.action === 'add')
    await insertManual(c, w, week, cmd.requestId, cmd.item);
  else if (cmd.action === 'recipe') {
    await c.query(
      'INSERT INTO kompass.meal_recipe_versions(workspace_id,recipe_id,version) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
      [w, cmd.recipeId, cmd.recipeVersion],
    );
    const added = await c.query(
      `INSERT INTO kompass.shopping_additions(workspace_id,week_start,id,recipe_id,recipe_version,servings)
 SELECT workspace_id,$2,$3,recipe_id,version,$6 FROM kompass.meal_recipe_versions
 WHERE workspace_id=$1 AND recipe_id=$4 AND version=$5 AND EXISTS(SELECT FROM jsonb_array_elements(content->'ingredients') item WHERE item->>'optional'='false')`,
      [w, week, cmd.requestId, cmd.recipeId, cmd.recipeVersion, cmd.servings],
    );
    if (!added.rowCount) throw new Error('INVALID_INPUT');
  } else {
    const removed = await c.query(
      `DELETE FROM kompass.shopping_additions WHERE workspace_id=$1 AND week_start=$2 AND id=$3 AND revision=$4 AND ($5 OR recipe_id IS NULL)`,
      [w, week, cmd.id, cmd.expected, cmd.action === 'drop'],
    );
    if (!removed.rowCount) throw new Error('CONFLICT');
    if (cmd.action === 'edit') await insertManual(c, w, week, cmd.id, cmd.item);
  }
  await reconcileShopping(c, w, week);
}
export function createShoppingStore(pool: pg.Pool) {
  function authorized<T>(
    actor: string,
    w: string,
    week: string | null,
    run: (c: Client) => Promise<T>,
  ) {
    if (week !== null) weekDate.parse(week);
    return withActor(pool, actor, async (c) => {
      await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
      return run(c);
    });
  }
  return {
    dashboard: (actor: string, w: string) =>
      authorized(actor, w, null, async (c) => {
        const zone = (
          await c.query(
            'SELECT time_zone FROM kompass.workspaces WHERE id=$1',
            [w],
          )
        ).rows[0].time_zone;
        const today = localDate(new Date(), zone);
        const week = normalizeWeek(today);
        const { items, dinners } = await readShoppingItems(c, w, week);
        const open = items.filter((i) => i.status === 'open');
        const linked = await linkedTask(c, w, week);
        const task =
          linked &&
          !linked.archived &&
          linked.status !== 'completed' &&
          linked.status !== 'paused'
            ? linked
            : null;
        const former =
          !!task?.assigneeId &&
          !(await workspaceAssignees(c, w)).some(
            (m) => m.id === task.assigneeId,
          );
        return foodDashboard.parse({
          today,
          week,
          meals: dinners.map(
            ({ date, kind, title, servings, revision, snapshot }) => ({
              date,
              kind,
              servings,
              revision,
              title: snapshot?.title ?? title,
              prep: snapshot?.prep ?? 0,
              cook: snapshot?.cook ?? 0,
            }),
          ),
          shopping: {
            total: items.length,
            remaining: open.length,
            items: open.slice(0, 4),
            assignee: task?.assigneeName ?? null,
            plannedDate: task?.plannedDate ?? null,
            former,
          },
        });
      }),
    list: (actor: string, w: string, week: string) =>
      authorized(actor, w, week, (c) => response(c, w, week)),
    save: (actor: string, w: string, week: string, body: unknown) =>
      authorized(actor, w, week, async (c) => {
        const cmd = shoppingCommand.parse(body);
        const args = [w, week, cmd.requestId, digest(cmd)];
        const fresh = await c.query(
          `INSERT INTO kompass.shopping_requests(workspace_id,week_start,request_id,fingerprint) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
          args,
        );
        if (fresh.rowCount) await apply(c, w, week, cmd);
        else if (
          !(
            await c.query(
              'SELECT 1 FROM kompass.shopping_requests WHERE workspace_id=$1 AND week_start=$2 AND request_id=$3 AND fingerprint=$4',
              args,
            )
          ).rowCount
        )
          throw new Error('CONFLICT');
        return response(c, w, week);
      }),
  };
}
