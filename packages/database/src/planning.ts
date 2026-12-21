import type pg from 'pg';
import { withActor } from './groups';
interface ItemInput {
  kind: string;
  title: string;
  description: string;
  desired: string;
  principles: string;
}
const itemColumns =
  'id,workspace_id AS "workspaceId",kind,title,description,desired,principles,archived,version';
export async function requireWorkspace(c: pg.PoolClient, id: string) {
  if (
    !(await c.query('SELECT id FROM kompass.workspaces WHERE id=$1', [id]))
      .rowCount
  )
    throw new Error('NOT_FOUND');
}
export async function readCompassItems(c: pg.PoolClient, workspace: string) {
  return (
    await c.query(
      `SELECT ${itemColumns} FROM kompass.compass_items WHERE workspace_id=$1 ORDER BY kind,title,id`,
      [workspace],
    )
  ).rows;
}
export function createPlanningStore(pool: pg.Pool) {
  return {
    readCompass(actor: string, workspace: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, workspace);
        return {
          items: await readCompassItems(c, workspace),
        };
      });
    },
    createItem(actor: string, workspace: string, input: ItemInput) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [workspace]);
        return (
          await c.query(
            `INSERT INTO kompass.compass_items(workspace_id,kind,title,description,desired,principles) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${itemColumns}`,
            [
              workspace,
              input.kind,
              input.title,
              input.description,
              input.desired,
              input.principles,
            ],
          )
        ).rows[0];
      });
    },
    updateItem(
      actor: string,
      workspace: string,
      id: string,
      input: ItemInput & { archived: boolean; expectedVersion: number },
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [workspace]);
        const current = await c.query(
          'SELECT version FROM kompass.compass_items WHERE workspace_id=$1 AND id=$2',
          [workspace, id],
        );
        if (!current.rowCount) throw new Error('NOT_FOUND');
        if (current.rows[0].version !== input.expectedVersion)
          throw new Error('CONFLICT');
        return (
          await c.query(
            `UPDATE kompass.compass_items SET kind=$3,title=$4,description=$5,desired=$6,principles=$7,archived=$8,version=version+1 WHERE workspace_id=$1 AND id=$2 RETURNING ${itemColumns}`,
            [
              workspace,
              id,
              input.kind,
              input.title,
              input.description,
              input.desired,
              input.principles,
              input.archived,
            ],
          )
        ).rows[0];
      });
    },
  };
}

export async function workspaceAssignees(c: pg.PoolClient, w: string) {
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
