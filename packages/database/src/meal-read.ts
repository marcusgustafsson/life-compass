import type pg from 'pg';
import { mealDTO } from '@kompass/contracts/food';
import { weekRange } from '@kompass/contracts/weekly';
export async function readDinners(c: pg.PoolClient, w: string, week: string) {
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
  return meals.map((m) => mealDTO.parse(m));
}
