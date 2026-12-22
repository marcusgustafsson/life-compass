import type pg from 'pg';
import {
  contentOf,
  recipeContent,
  recipeCreate,
  recipeEdit,
  recipeDTO,
  recipeList,
} from '@kompass/contracts/food';
import { withActor } from './groups';

interface Row {
  id: string;
  workspaceId: string;
  version: number;
  favorite: boolean;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
  content: unknown;
}
const select = `SELECT r.workspace_id AS "workspaceId",r.id,r.content,r.version,r.archived,
 r.created_at AS "createdAt",r.updated_at AS "updatedAt", f.recipe_id IS NOT NULL AS favorite
 FROM kompass.recipes r LEFT JOIN kompass.recipe_favorites f
 ON f.workspace_id=r.workspace_id AND f.recipe_id=r.id AND f.user_id=kompass.actor_id()
 WHERE r.workspace_id=$1`;
function dto({ content, createdAt, updatedAt, ...meta }: Row) {
  return recipeDTO.parse({
    ...recipeContent.parse(content),
    ...meta,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  });
}
async function one(c: pg.PoolClient, w: string, id: string) {
  const row = (await c.query<Row>(select + ' AND r.id=$2', [w, id])).rows[0];
  if (!row) throw new Error('NOT_FOUND');
  return dto(row);
}
export function createFoodStore(pool: pg.Pool) {
  function authorized<T>(
    actor: string,
    w: string,
    run: (c: pg.PoolClient) => Promise<T>,
  ) {
    return withActor(pool, actor, async (c) => {
      await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
      return run(c);
    });
  }
  return {
    list: (
      actor: string,
      w: string,
      {
        archive,
        after,
      }: { archive?: 'yes' | undefined; after?: string | undefined },
    ) =>
      authorized(actor, w, async (c) => {
        const rows = (
          await c.query<Row>(
            select +
              (archive
                ? ' AND r.archived AND ($2::uuid IS NULL OR r.id>$2) ORDER BY r.id LIMIT 26'
                : ' AND NOT r.archived ORDER BY r.updated_at DESC,r.id LIMIT 201'),
            archive ? [w, after ?? null] : [w],
          )
        ).rows;
        return recipeList.parse({
          next: archive && rows.length > 25 ? rows[24]!.id : null,
          items: (archive ? rows.slice(0, 25) : rows).map(dto),
        });
      }),
    create: (actor: string, w: string, body: unknown) =>
      authorized(actor, w, async (c) => {
        const recipe = recipeCreate.parse(body),
          payload = JSON.stringify(contentOf(recipe));
        const args = [w, recipe.id, payload];
        const existing = (
          await c.query(
            'SELECT initial_payload=$3::jsonb AND created_by=kompass.actor_id() AS same FROM kompass.recipes WHERE workspace_id=$1 AND id=$2',
            args,
          )
        ).rows[0];
        if (existing && !existing.same) throw new Error('CONFLICT');
        if (!existing)
          await c.query(
            'INSERT INTO kompass.recipes(workspace_id,id,content,initial_payload) VALUES($1,$2,$3,$3)',
            args,
          );
        return one(c, w, recipe.id);
      }),
    edit: (actor: string, w: string, id: string, body: unknown) =>
      authorized(actor, w, async (c) => {
        const recipe = recipeEdit.parse(body);
        if (recipe.id !== id) throw new Error('INVALID_INPUT');
        const current = await one(c, w, id);
        if (recipe.expectedVersion !== current.version)
          throw new Error('CONFLICT');
        const r = await c.query(
          'UPDATE kompass.recipes SET content=$3,archived=$4,version=version+1 WHERE workspace_id=$1 AND id=$2 AND version=$5',
          [
            w,
            id,
            JSON.stringify(contentOf(recipe)),
            recipe.archived,
            recipe.expectedVersion,
          ],
        );
        if (r.rowCount !== 1) throw new Error('CONFLICT');
        return one(c, w, id);
      }),
    favorite: (actor: string, w: string, id: string, favorite: boolean) =>
      authorized(actor, w, async (c) => {
        await one(c, w, id);
        await c.query(
          favorite
            ? 'INSERT INTO kompass.recipe_favorites(workspace_id,recipe_id) VALUES($1,$2) ON CONFLICT DO NOTHING'
            : 'DELETE FROM kompass.recipe_favorites WHERE workspace_id=$1 AND recipe_id=$2 AND user_id=kompass.actor_id()',
          [w, id],
        );
        return one(c, w, id);
      }),
  };
}
export { createMealStore } from './meals';
export { createShoppingStore } from './shopping';
