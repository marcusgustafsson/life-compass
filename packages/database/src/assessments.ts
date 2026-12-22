import type pg from 'pg';
import { withActor } from './groups';
import { requireWorkspace } from './planning';
import {
  defaultAreaTitles,
  type AssessmentInput as Input,
} from '@kompass/contracts/planning';
type EntryInput = Input['entries'][number];
const entryOrder = 'e.area_position NULLS LAST,e.area_title,e.area_id';
const ratingFields =
  "'areaTitle',e.area_title,'satisfaction',e.satisfaction,'importance',e.importance,'target',e.target";
export async function readAssessments(
  c: pg.PoolClient,
  workspace: string,
  id?: string,
) {
  const rows = await c.query<{
    id: string;
    workspaceId: string;
    title: string;
    assessedOn: string;
    recordedAt: Date;
    entries: (EntryInput & {
      areaTitle: string;
      areaDescription: string | null;
    })[];
  }>(
    `
 SELECT a.id,a.workspace_id AS "workspaceId",a.title,a.assessed_on::text AS "assessedOn",a.recorded_at AS "recordedAt",
 coalesce((SELECT jsonb_agg(jsonb_build_object('areaId',e.area_id,${ratingFields},'areaDescription',e.area_description,'working',e.working,'nextAction',e.next_action,'desired',e.desired,'priority',e.priority,'reflection',e.reflection,'improvement',e.improvement) ORDER BY ${entryOrder}) FROM kompass.assessment_entries e WHERE e.workspace_id=a.workspace_id AND e.assessment_id=a.id),'[]'::jsonb) AS entries
 FROM kompass.assessments a WHERE a.workspace_id=$1 AND ($2::uuid IS NULL OR a.id=$2) ORDER BY a.assessed_on DESC,a.recorded_at DESC,a.id`,
    [workspace, id ?? null],
  );
  return rows.rows.map((row) => ({
    ...row,
    recordedAt: row.recordedAt.toISOString(),
  }));
}
export function createAssessmentStore(pool: pg.Pool) {
  return {
    initialize(actor: string, workspace: string) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [workspace]);
        if (
          (
            await c.query(
              "SELECT 1 FROM kompass.compass_items WHERE workspace_id=$1 AND kind='area' LIMIT 1",
              [workspace],
            )
          ).rowCount
        )
          throw new Error('CONFLICT');
        await c.query(
          "INSERT INTO kompass.compass_items(workspace_id,kind,title,area_position) SELECT $1,'area',title,pos FROM unnest($2::text[]) WITH ORDINALITY AS defaults(title,pos)",
          [workspace, defaultAreaTitles],
        );
        return { ok: true };
      });
    },
    reorder(
      actor: string,
      workspace: string,
      { expected, ordered }: { expected: string[]; ordered: string[] },
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [workspace]);
        const active = await c.query<{ id: string }>(
          "SELECT id FROM kompass.compass_items WHERE workspace_id=$1 AND kind='area' AND NOT archived ORDER BY area_position NULLS LAST,title,id",
          [workspace],
        );
        if (
          active.rows.length !== expected.length ||
          active.rows.some((row, i) => row.id !== expected[i])
        )
          throw new Error('CONFLICT');
        const result = await c.query(
          "UPDATE kompass.compass_items c SET area_position=seq.pos FROM unnest($2::uuid[]) WITH ORDINALITY AS seq(id,pos) WHERE c.workspace_id=$1 AND c.kind='area' AND NOT c.archived AND c.id=seq.id",
          [workspace, ordered],
        );
        if (result.rowCount !== expected.length)
          throw new Error('INVALID_INPUT');
        return { ok: true };
      });
    },
    latest(actor: string, workspace: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, workspace);
        const { rows } = await c.query(
          `SELECT a.assessed_on::text AS "assessedOn",
        (SELECT jsonb_agg(jsonb_build_object(${ratingFields}) ORDER BY ${entryOrder})
         FROM kompass.assessment_entries e WHERE e.workspace_id=a.workspace_id AND e.assessment_id=a.id) AS entries
        FROM kompass.assessments a WHERE a.workspace_id=$1 ORDER BY a.assessed_on DESC,a.recorded_at DESC,a.id LIMIT 1`,
          [workspace],
        );
        return { latest: rows[0] ?? null };
      });
    },
    list(actor: string, workspace: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, workspace);
        return { assessments: await readAssessments(c, workspace) };
      });
    },
    create(actor: string, workspace: string, input: Input) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [workspace]);
        const areas = await c.query<{
          id: string;
          title: string;
          description: string;
          version: number;
        }>(
          "SELECT id,title,description,version FROM kompass.compass_items WHERE workspace_id=$1 AND kind='area' AND NOT archived AND id=ANY($2::uuid[]) ORDER BY area_position NULLS LAST,title,id",
          [workspace, input.entries.map((e) => e.areaId)],
        );
        for (const entry of input.entries) {
          if (
            entry.expectedAreaVersion !== undefined &&
            areas.rows.find((a) => a.id === entry.areaId.toLowerCase())
              ?.version !== entry.expectedAreaVersion
          )
            throw new Error('CONFLICT');
        }
        if (
          areas.rowCount !== input.entries.length ||
          input.entries.length === 0 ||
          input.entries.length > 30
        )
          throw new Error('INVALID_INPUT');
        const id = (
          await c.query<{ id: string }>(
            'INSERT INTO kompass.assessments(workspace_id,title,assessed_on) VALUES($1,$2,$3) RETURNING id',
            [workspace, input.title, input.assessedOn],
          )
        ).rows[0]!.id;
        for (const [index, area] of areas.rows.entries()) {
          const entry = input.entries.find(
            (e) => e.areaId.toLowerCase() === area.id,
          )!;
          await c.query(
            'INSERT INTO kompass.assessment_entries(workspace_id,assessment_id,area_id,area_title,satisfaction,importance,desired,priority,reflection,improvement,target,working,next_action,area_description,area_position) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)',
            [
              workspace,
              id,
              entry.areaId,
              area.title,
              entry.satisfaction,
              entry.importance,
              entry.desired,
              entry.priority,
              entry.reflection,
              entry.improvement,
              entry.target,
              entry.working,
              entry.nextAction,
              area.description,
              index + 1,
            ],
          );
        }
        return (await readAssessments(c, workspace, id))[0]!;
      });
    },
  };
}
