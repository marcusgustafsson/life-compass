import type pg from 'pg';
import {
  exerciseSession,
  publishedResult,
  type ExerciseInput,
  type ExerciseShare,
} from '@kompass/contracts/exercises';
import { withActor } from './groups';
import { requireWorkspace } from './planning';

const columns = 'id,kind,step,answers,version,completed_at';
const copyColumns =
  'id,kind,author_name AS "authorName",destination_name AS "destinationName",results,published_at AS "publishedAt"';
function session(row: pg.QueryResultRow) {
  return exerciseSession.parse({
    ...row.answers,
    id: row.id,
    version: row.version,
    kind: row.kind,
    step: row.step,
    completedAt: row.completed_at?.toISOString() ?? null,
  });
}
function copy(row: pg.QueryResultRow) {
  return { ...row, publishedAt: row.publishedAt.toISOString() };
}
export function createExerciseStore(pool: pg.Pool) {
  return {
    aspirations(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        return (
          await c.query(
            `
          SELECT item->>'title' AS title, item->>'aspiration' AS aspiration
          FROM kompass.exercise_sessions s
          CROSS JOIN LATERAL jsonb_array_elements(s.answers->'entries') WITH ORDINALITY AS ideas(item,position)
          WHERE s.workspace_id=$1 AND s.kind='future' AND s.completed_at IS NOT NULL AND length(trim(item->>'aspiration'))>0
          ORDER BY s.completed_at DESC,position`,
            [w],
          )
        ).rows;
      });
    },
    list(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, w);
        const sessions = await c.query(
          'SELECT ' +
            columns +
            ' FROM kompass.exercise_sessions WHERE workspace_id=$1 ORDER BY completed_at DESC,id',
          [w],
        );
        const copies = await c.query(
          'SELECT ' +
            copyColumns +
            ` FROM kompass.exercise_copies
 WHERE workspace_id=$1 OR (author_id=$2 AND EXISTS(SELECT 1 FROM kompass.workspaces WHERE id=$1 AND kind='personal'))
 ORDER BY published_at DESC,id`,
          [w, actor],
        );
        return {
          sessions: sessions.rows.map(session),
          timeAreas: (
            await c.query(
              `
            WITH latest AS (
              SELECT id,assessed_on FROM kompass.assessments WHERE workspace_id=$1
              ORDER BY assessed_on DESC,recorded_at DESC,id LIMIT 1
            )
            SELECT a.id AS "assessmentId",a.assessed_on::text AS "assessedOn",e.area_id AS "areaId",
                   e.area_title AS title,e.importance
            FROM latest a JOIN kompass.assessment_entries e ON e.assessment_id=a.id
            WHERE e.workspace_id=$1 ORDER BY e.area_position NULLS LAST,e.area_title,e.area_id`,
              [w],
            )
          ).rows,
          copies: copies.rows.map(copy),
        };
      });
    },
    save(actor: string, w: string, input: ExerciseInput) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const { id, kind, step, expectedVersion, complete, ...answers } = input;
        // A resumed draft may refer to a previous immutable wheel. Never join by title.
        for (const entry of answers.entries) {
          const ref = entry.wheel;
          if (!ref) continue;
          const match = await c.query(
            `
           SELECT 1 FROM kompass.assessment_entries e JOIN kompass.assessments a
           ON a.workspace_id=e.workspace_id AND a.id=e.assessment_id
           WHERE e.workspace_id=$1 AND e.assessment_id=$2 AND e.area_id=$3 AND e.area_title=$4
           AND e.importance IS NOT DISTINCT FROM $5 AND a.assessed_on=$6`,
            [
              w,
              ref.assessmentId,
              ref.areaId,
              entry.title,
              ref.importance,
              ref.assessedOn,
            ],
          );
          if (!match.rowCount) throw new Error('INVALID_INPUT');
        }
        const params = [w, kind, step, JSON.stringify(answers), complete];
        const result = id
          ? await c.query(
              `UPDATE kompass.exercise_sessions SET step=$3,answers=$4,version=version+1,
 completed_at=CASE WHEN $5 THEN clock_timestamp() END
 WHERE workspace_id=$1 AND kind=$2 AND id=$6 AND version=$7 AND completed_at IS NULL RETURNING ` +
                columns,
              [...params, id, expectedVersion],
            )
          : await c.query(
              `INSERT INTO kompass.exercise_sessions(workspace_id,kind,step,answers,completed_at)
 VALUES($1,$2,$3,$4,CASE WHEN $5 THEN clock_timestamp() END)
 ON CONFLICT (workspace_id,kind) WHERE completed_at IS NULL DO NOTHING RETURNING ` +
                columns,
              params,
            );
        if (!result.rowCount) throw new Error('CONFLICT');
        return session(result.rows[0]);
      });
    },
    share(actor: string, w: string, id: string, input: ExerciseShare) {
      return withActor(pool, actor, async (c) => {
        const source = await c.query(
          'SELECT kind FROM kompass.workspaces WHERE id=$1',
          [w],
        );
        if (!source.rowCount) throw new Error('NOT_FOUND');
        if (source.rows[0].kind !== 'personal')
          throw new Error('INVALID_INPUT');
        const dest = input.destinationWorkspaceId;
        await c.query('SELECT kompass.lock_content_workspace($1)', [dest]);
        const group = await c.query(
          'SELECT g.name FROM kompass.workspaces w JOIN kompass.groups g ON g.id=w.group_id WHERE w.id=$1',
          [dest],
        );
        if (!group.rowCount) throw new Error('INVALID_INPUT');
        const snapshot = await c.query(
          'SELECT ' +
            columns +
            ' FROM kompass.exercise_sessions WHERE workspace_id=$1 AND id=$2 AND completed_at IS NOT NULL',
          [w, id],
        );
        if (!snapshot.rowCount) throw new Error('NOT_FOUND');
        const saved = session(snapshot.rows[0]);
        const results = input.indexes.map((i) => {
          const entry = saved.entries[i];
          if (!entry) throw new Error('INVALID_INPUT');
          return publishedResult(saved.kind, entry);
        });
        const author = (
          await c.query('SELECT display_name FROM kompass.users WHERE id=$1', [
            actor,
          ])
        ).rows[0].display_name;
        if (author !== input.expectedAuthorName)
          throw new Error('PREVIEW_CHANGED');
        const created = await c.query(
          'INSERT INTO kompass.exercise_copies(workspace_id,author_id,author_name,destination_name,kind,results) VALUES($1,$2,$3,$4,$5,$6) RETURNING ' +
            copyColumns,
          [dest, actor, author, group.rows[0].name, saved.kind, results],
        );
        return copy(created.rows[0]);
      });
    },
    revoke(actor: string, id: string) {
      return withActor(pool, actor, async (c) => {
        const result = await c.query(
          'DELETE FROM kompass.exercise_copies WHERE id=$1 AND author_id=$2',
          [id, actor],
        );
        if (!result.rowCount) throw new Error('NOT_FOUND');
        return { ok: true };
      });
    },
  };
}
