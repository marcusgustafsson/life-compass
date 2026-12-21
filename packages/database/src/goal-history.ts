import type pg from 'pg';
import { withActor } from './groups';
import { requireWorkspace } from './planning';
export async function appendGoalEvent(
  c: pg.PoolClient,
  w: string,
  goal: { id: string },
  kind: 'created' | 'updated' | 'milestone_progress',
  reason: string,
) {
  const author = (
    await c.query(
      'SELECT display_name FROM kompass.users WHERE id=kompass.actor_id()',
    )
  ).rows[0];
  await c.query(
    'INSERT INTO kompass.goal_events(workspace_id,goal_id,author_name,kind,snapshot,reason) VALUES($1,$2,$3,$4,$5,$6)',
    [w, goal.id, author.display_name, kind, JSON.stringify(goal), reason],
  );
}
export function createGoalHistoryStore(pool: pg.Pool) {
  return {
    read(actor: string, w: string, goalId: string, before?: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        if (
          !(
            await c.query(
              'SELECT id FROM kompass.goals WHERE workspace_id=$1 AND id=$2',
              [w, goalId],
            )
          ).rowCount
        )
          throw new Error('NOT_FOUND');
        if (
          before &&
          !(
            await c.query(
              'SELECT id FROM kompass.goal_events WHERE workspace_id=$1 AND goal_id=$2 AND id=$3',
              [w, goalId, before],
            )
          ).rowCount
        )
          throw new Error('INVALID_INPUT');
        const rows = (
          await c.query(
            `SELECT id,goal_id AS "goalId",recorded_at AS "recordedAt",author_id AS "authorId",author_name AS "authorName",kind,schema_version AS "schemaVersion",snapshot,reason FROM kompass.goal_events e WHERE workspace_id=$1 AND goal_id=$2 ${before ? 'AND (recorded_at,id)<(SELECT recorded_at,id FROM kompass.goal_events WHERE workspace_id=$1 AND goal_id=$2 AND id=$3)' : ''} ORDER BY recorded_at DESC,id DESC LIMIT 51`,
            before ? [w, goalId, before] : [w, goalId],
          )
        ).rows;
        return {
          events: rows
            .slice(0, 50)
            .map((e) => ({ ...e, recordedAt: e.recordedAt.toISOString() })),
          nextCursor: rows.length > 50 ? rows[49].id : null,
        };
      });
    },
  };
}
