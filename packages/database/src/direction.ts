import type pg from 'pg';
import {
  dreamView,
  dream,
  ideas,
  timeline,
  type DreamInput,
  type DreamUpdate,
} from '@kompass/contracts/direction';
import { withActor } from './groups';
import { expectVersion, saveGoalInTransaction } from './annual';
const columns =
  'id,title,motivation,goal_id AS "goalId",savings_id AS "savingsId",version,archived';
async function current(c: pg.PoolClient, w: string, id: string) {
  const row = (
    await c.query(
      `SELECT ${columns} FROM kompass.dreams WHERE workspace_id=$1 AND id=$2`,
      [w, id],
    )
  ).rows[0];
  return row ? dream.parse(row) : null;
}
async function checkLink(
  c: pg.PoolClient,
  w: string,
  table: 'goals' | 'savings_plans',
  id: string | null,
  old?: string | null,
) {
  if (!id || old === id) return;
  if (
    !(
      await c.query(
        `SELECT 1 FROM kompass.${table} WHERE workspace_id=$1 AND id=$2 AND NOT archived`,
        [w, id],
      )
    ).rowCount
  )
    throw new Error('INVALID_INPUT');
}
const visions =
  "SELECT title FROM kompass.compass_items WHERE workspace_id=$1 AND kind='vision' AND NOT archived ORDER BY title,id";
export function createDirectionStore(pool: pg.Pool) {
  function scoped<T>(
    actor: string,
    w: string,
    action: (c: pg.PoolClient) => Promise<T>,
  ) {
    return withActor(pool, actor, async (c) => {
      await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
      return action(c);
    });
  }
  return {
    list(actor: string, w: string) {
      return scoped(actor, w, async (c) =>
        dreamView.parse({
          dreams: (
            await c.query(
              `SELECT ${columns} FROM kompass.dreams WHERE workspace_id=$1 ORDER BY archived,title,id`,
              [w],
            )
          ).rows,
          goals: (
            await c.query(
              'SELECT id,title,archived FROM kompass.goals WHERE workspace_id=$1 ORDER BY title,id',
              [w],
            )
          ).rows,
          savings: (
            await c.query(
              'SELECT id,title,archived FROM kompass.savings_plans WHERE workspace_id=$1 ORDER BY title,id',
              [w],
            )
          ).rows,
          visions: (await c.query(visions, [w])).rows.map((v) => v.title),
        }),
      );
    },
    save(
      actor: string,
      w: string,
      input: DreamInput &
        Partial<Pick<DreamUpdate, 'archived' | 'expectedVersion'>>,
    ) {
      return scoped(actor, w, async (c) => {
        const old = await current(c, w, input.id);
        const edit = input.expectedVersion !== undefined;
        if (edit) expectVersion(old, input.expectedVersion!);
        else if (old) {
          if (
            old.version === 1 &&
            old.title === input.title &&
            old.motivation === input.motivation &&
            old.goalId === input.goalId &&
            old.savingsId === input.savingsId
          )
            return old;
          throw new Error('CONFLICT');
        }
        await checkLink(c, w, 'goals', input.goalId, old?.goalId);
        await checkLink(c, w, 'savings_plans', input.savingsId, old?.savingsId);
        const values = [
          w,
          input.id,
          input.title,
          input.motivation,
          input.goalId,
          input.savingsId,
        ];
        const row = await c.query(
          edit
            ? `UPDATE kompass.dreams SET title=$3,motivation=$4,goal_id=$5,savings_id=$6,archived=$7,version=version+1 WHERE workspace_id=$1 AND id=$2 RETURNING ${columns}`
            : `INSERT INTO kompass.dreams(workspace_id,id,title,motivation,goal_id,savings_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING ${columns}`,
          edit ? [...values, input.archived] : values,
        );
        return dream.parse(row.rows[0]);
      });
    },
    convert(actor: string, w: string, id: string, expected: number) {
      return scoped(actor, w, async (c) => {
        const old = await current(c, w, id);
        if (!old) throw new Error('NOT_FOUND');
        expectVersion(old, expected);
        if (old.goalId || old.archived) throw new Error('CONFLICT');
        const goal = await saveGoalInTransaction(c, w, {
          type: 'qualitative',
          title: old.title,
          motivation: old.motivation,
          description: '',
          progressNote: '',
          areaId: null,
          status: 'planned',
          baseline: null,
          current: null,
          target: null,
          unit: '',
        });
        return dream.parse(
          (
            await c.query(
              `UPDATE kompass.dreams SET goal_id=$3,version=version+1 WHERE workspace_id=$1 AND id=$2 RETURNING ${columns}`,
              [w, id, goal.id],
            )
          ).rows[0],
        );
      });
    },
    ideas(actor: string, w: string) {
      return scoped(actor, w, async (c) => {
        // Select the latest entry before filtering blanks. A cleared step supersedes an older one.
        const steps = (
          await c.query(
            `SELECT * FROM (
 SELECT DISTINCT ON (e.area_id) e.next_action AS text,e.area_title || ' · ' || a.assessed_on::text AS context
 FROM kompass.assessment_entries e JOIN kompass.assessments a ON (a.workspace_id,a.id)=(e.workspace_id,e.assessment_id)
 JOIN kompass.compass_items i ON (i.workspace_id,i.id)=(e.workspace_id,e.area_id)
 WHERE e.workspace_id=$1 AND NOT i.archived
 ORDER BY e.area_id,a.assessed_on DESC,a.recorded_at DESC,a.id
 ) latest WHERE btrim(text)<>'' ORDER BY context`,
            [w],
          )
        ).rows;
        const dreams = (
          await c.query(
            `SELECT d.title AS text,g.id AS "goalId" FROM kompass.dreams d
 LEFT JOIN kompass.goals g ON (g.workspace_id,g.id)=(d.workspace_id,d.goal_id) AND NOT g.archived
 WHERE d.workspace_id=$1 AND NOT d.archived ORDER BY d.title,d.id`,
            [w],
          )
        ).rows;
        return ideas.parse([
          ...steps.map((s) => ({ kind: 'wheel', ...s, goalId: null })),
          ...(await c.query(visions, [w])).rows.map((v) => ({
            kind: 'vision',
            text: v.title,
            goalId: null,
            context: null,
          })),
          ...dreams.map((d) => ({ kind: 'dream', ...d, context: null })),
        ]);
      });
    },
    history(actor: string, w: string, year: number) {
      return scoped(actor, w, async (c) => {
        const rows = (
          await c.query(
            `WITH records AS (
 SELECT period_type AS kind,period_start AS first,period_end AS last,revision,recorded_at,snapshot,period_index
 FROM kompass.annual_reviews WHERE workspace_id=$1 AND period_start BETWEEN make_date($2,1,1) AND make_date($2,12,31)
 UNION ALL
 SELECT r.kind,p.week_start,p.week_start+6,r.revision,r.recorded_at,r.snapshot,NULL
 FROM kompass.weekly_plans p JOIN (
 SELECT 'weekly' AS kind,workspace_id,plan_id,revision,recorded_at,snapshot FROM kompass.weekly_reviews WHERE workspace_id=$1
 UNION ALL
 SELECT 'agreement',workspace_id,plan_id,NULL,recorded_at,snapshot FROM kompass.weekly_agreements WHERE workspace_id=$1
 ) r ON (r.workspace_id,r.plan_id)=(p.workspace_id,p.id)
 WHERE p.workspace_id=$1 AND p.week_start BETWEEN make_date($2,1,1)-6 AND make_date($2,12,31)
 )
 SELECT kind,first::text AS start,last::text AS "end",revision,recorded_at AS "recordedAt",
 CASE kind WHEN 'agreement' THEN snapshot->>'focus' WHEN 'weekly' THEN snapshot#>>'{plan,focus}' ELSE snapshot#>>'{plan,theme}' END AS theme,
 CASE kind WHEN 'agreement' THEN (SELECT string_agg(value,E'\\n' ORDER BY ordinality) FROM jsonb_array_elements_text(snapshot->'priorities') WITH ORDINALITY)
 WHEN 'weekly' THEN (SELECT string_agg(value->>'title',E'\\n' ORDER BY ordinality) FROM jsonb_array_elements(snapshot#>'{plan,priorities}') WITH ORDINALITY)
 ELSE snapshot#>>'{plan,priorities}' END AS priorities,
 CASE WHEN kind='quarterly' THEN (SELECT q->>'priorities' FROM jsonb_array_elements(snapshot#>'{plan,quarters}') q WHERE q->>'quarter'=period_index::text) END AS quarter,
 snapshot->>'conclusion' AS conclusion,snapshot->>'nextSteps' AS "nextSteps",
 snapshot#>>'{notes,needs}' AS needs,snapshot#>>'{notes,together}' AS together
 FROM records ORDER BY first DESC,recorded_at DESC,revision DESC`,
            [w, year],
          )
        ).rows;
        return timeline.parse(
          rows.map((r) => ({ ...r, recordedAt: r.recordedAt.toISOString() })),
        );
      });
    },
  };
}
