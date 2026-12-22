import type pg from 'pg';
import { mealCommand, mealWeek, type Meal } from '@kompass/contracts/food';
import { weekRange } from '@kompass/contracts/weekly';
import { withActor } from './groups';
import { localDate } from './annual-metrics';

async function readWeek(c: pg.PoolClient, w: string, week: string) {
  const { from, toExclusive } = weekRange(week);
  const meals = (
    await c.query(
      `SELECT m.day::text AS date,m.revision,m.kind,m.title,m.servings,m.recipe_id AS "recipeId",m.recipe_version AS "recipeVersion",v.content AS snapshot
 FROM kompass.planned_meals m LEFT JOIN kompass.meal_recipe_versions v
 ON (v.workspace_id,v.recipe_id,v.version)=(m.workspace_id,m.recipe_id,m.recipe_version)
 WHERE m.workspace_id=$1 AND m.day>=$2 AND m.day<$3 AND m.meal_type='dinner' ORDER BY m.day`,
      [w, from, toExclusive],
    )
  ).rows;
  const zone = (
    await c.query('SELECT time_zone FROM kompass.workspaces WHERE id=$1', [w])
  ).rows[0].time_zone;
  const recent = (
    await c.query(
      `SELECT recipe_id FROM kompass.planned_meals WHERE workspace_id=$1 AND recipe_id IS NOT NULL AND day<$2
 GROUP BY recipe_id ORDER BY max(day) DESC,recipe_id LIMIT 10`,
      [w, localDate(new Date(), zone)],
    )
  ).rows.map((r) => r.recipe_id);
  return mealWeek.parse({ meals, recent });
}
type Slot = Pick<
  Meal,
  'kind' | 'title' | 'servings' | 'recipeId' | 'recipeVersion'
>;
async function insert(c: pg.PoolClient, w: string, date: string, m: Slot) {
  const inserted = await c.query(
    `INSERT INTO kompass.planned_meals(workspace_id,day,kind,title,servings,recipe_id,recipe_version)
 VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
    [w, date, m.kind, m.title, m.servings, m.recipeId, m.recipeVersion],
  );
  if (!inserted.rowCount) throw new Error('CONFLICT');
}
export function createMealStore(pool: pg.Pool) {
  return {
    read: (actor: string, w: string, week: string) =>
      withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        return readWeek(c, w, week);
      }),
    save: (actor: string, w: string, week: string, body: unknown) =>
      withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const change = mealCommand.parse(body);
        const { date, action } = change;
        const range = weekRange(week);
        if (date < range.from || date >= range.toExclusive)
          throw new Error('INVALID_INPUT');
        const current = (await readWeek(c, w, week)).meals.find(
          (m) => m.date === date,
        );
        if ((current?.revision ?? null) !== change.expected)
          throw new Error('CONFLICT');
        if (action === 'move' || action === 'copy') {
          if (!current || date === change.target)
            throw new Error('INVALID_INPUT');
          await insert(c, w, change.target, current);
        }
        if (current && action !== 'copy') {
          const removed = await c.query(
            "DELETE FROM kompass.planned_meals WHERE workspace_id=$1 AND day=$2 AND meal_type='dinner' AND revision=$3",
            [w, date, current.revision],
          );
          if (!removed.rowCount) throw new Error('CONFLICT');
        }
        if (action === 'recipe') {
          await c.query(
            'INSERT INTO kompass.meal_recipe_versions(workspace_id,recipe_id,version) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
            [w, change.recipeId, change.recipeVersion],
          );
          await insert(c, w, date, { ...change, kind: action, title: '' });
        } else if (action === 'servings' && current) {
          await insert(c, w, date, { ...current, servings: change.servings });
        } else if (
          action === 'text' ||
          action === 'leftovers' ||
          action === 'out'
        ) {
          await insert(c, w, date, {
            ...change,
            kind: action,
            recipeId: null,
            recipeVersion: null,
          });
        }
        return readWeek(c, w, week);
      }),
  };
}
