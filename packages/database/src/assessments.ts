import type pg from 'pg';
import { withActor } from './groups';
import { requireWorkspace } from './planning';
export interface EntryInput {
  areaId: string;
  satisfaction: number;
  importance: number;
  desired: string;
  priority: string;
  reflection: string;
  improvement: string;
}
interface Input {
  title: string;
  assessedOn: string;
  entries: EntryInput[];
}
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
    entries: (EntryInput & { areaTitle: string })[];
  }>(
    `
 SELECT a.id,a.workspace_id AS "workspaceId",a.title,a.assessed_on::text AS "assessedOn",a.recorded_at AS "recordedAt",
 coalesce((SELECT jsonb_agg(jsonb_build_object('areaId',e.area_id,'areaTitle',e.area_title,'satisfaction',e.satisfaction,'importance',e.importance,'desired',e.desired,'priority',e.priority,'reflection',e.reflection,'improvement',e.improvement) ORDER BY e.area_title,e.area_id) FROM kompass.assessment_entries e WHERE e.workspace_id=a.workspace_id AND e.assessment_id=a.id),'[]'::jsonb) AS entries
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
    list(actor: string, workspace: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, workspace);
        return { assessments: await readAssessments(c, workspace) };
      });
    },
    create(actor: string, workspace: string, input: Input) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [workspace]);
        const areas = await c.query<{ id: string; title: string }>(
          "SELECT id,title FROM kompass.compass_items WHERE workspace_id=$1 AND kind='area' AND NOT archived AND id=ANY($2::uuid[])",
          [workspace, input.entries.map((e) => e.areaId)],
        );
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
        for (const entry of input.entries)
          await c.query(
            'INSERT INTO kompass.assessment_entries(workspace_id,assessment_id,area_id,area_title,satisfaction,importance,desired,priority,reflection,improvement) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
            [
              workspace,
              id,
              entry.areaId,
              areas.rows.find((a) => a.id === entry.areaId)!.title,
              entry.satisfaction,
              entry.importance,
              entry.desired,
              entry.priority,
              entry.reflection,
              entry.improvement,
            ],
          );
        return (await readAssessments(c, workspace, id))[0]!;
      });
    },
  };
}
