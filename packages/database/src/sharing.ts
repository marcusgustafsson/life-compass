import type pg from 'pg';
import { withActor } from './groups';
import { requireWorkspace } from './planning';
import { readAssessments } from './assessments';
import { sharedField, type ShareInput } from '@kompass/contracts/planning';
const columns =
  'id,title,assessed_on::text AS "assessedOn",published_at AS "publishedAt",author_id AS "authorId",author_name AS "authorName",destination_name AS "destinationName",entries';
interface CopyRow {
  id: string;
  title: string;
  assessedOn: string;
  publishedAt: Date;
  authorId: string;
  authorName: string;
  destinationName: string;
  entries: Record<string, string | number>[];
}
const copyDto = (row: CopyRow) => ({
  ...row,
  publishedAt: row.publishedAt.toISOString(),
});
export function createSharingStore(pool: pg.Pool) {
  return {
    publish(
      actor: string,
      workspace: string,
      assessmentId: string,
      input: ShareInput,
    ) {
      return withActor(pool, actor, async (c) => {
        const source = (
          await c.query<{ kind: string }>(
            'SELECT kind FROM kompass.workspaces WHERE id=$1',
            [workspace],
          )
        ).rows[0];
        if (!source) throw new Error('NOT_FOUND');
        if (source.kind !== 'personal') throw new Error('INVALID_INPUT');
        await c.query('SELECT kompass.lock_content_workspace($1)', [
          input.destinationWorkspaceId,
        ]);
        const destination = (
          await c.query<{ kind: string; name: string }>(
            'SELECT w.kind,g.name FROM kompass.workspaces w LEFT JOIN kompass.groups g ON g.id=w.group_id WHERE w.id=$1',
            [input.destinationWorkspaceId],
          )
        ).rows[0]!;
        if (destination.kind !== 'group') throw new Error('INVALID_INPUT');
        const assessment = (
          await readAssessments(c, workspace, assessmentId)
        )[0];
        if (!assessment) throw new Error('NOT_FOUND');
        const selections =
          input.selections ??
          input.areaIds?.map((areaId) => ({
            areaId,
            fields: input.fields ?? [],
          })) ??
          [];
        const chosen = new Map(
          selections.map((row) => [row.areaId, row.fields]),
        );
        const selected = assessment.entries.filter((e) => chosen.has(e.areaId));
        if (!selected.length || selected.length !== selections.length)
          throw new Error('INVALID_INPUT');
        const entries = selected.map((e) => {
          const out: Record<string, string | number> = {
            areaTitle: e.areaTitle,
          };
          for (const field of chosen.get(e.areaId)!) {
            if (!sharedField.options.includes(field))
              throw new Error('INVALID_INPUT');
            const value = e[field];
            if (value !== null) out[field] = value;
          }
          if (Object.keys(out).length < 2) throw new Error('INVALID_INPUT');
          return out;
        });
        const author = (
          await c.query<{ display_name: string }>(
            'SELECT display_name FROM kompass.users WHERE id=$1',
            [actor],
          )
        ).rows[0]!;
        if (author.display_name !== input.expectedAuthorName)
          throw new Error('PREVIEW_CHANGED');
        const row = (
          await c.query<CopyRow>(
            `INSERT INTO kompass.shared_assessments(workspace_id,author_id,author_name,destination_name,title,assessed_on,entries) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${columns}`,
            [
              input.destinationWorkspaceId,
              actor,
              author.display_name,
              destination.name,
              input.title,
              assessment.assessedOn,
              JSON.stringify(entries),
            ],
          )
        ).rows[0]!;
        return copyDto(row);
      });
    },
    list(actor: string, workspace: string) {
      return withActor(pool, actor, async (c) => {
        await requireWorkspace(c, workspace);
        return {
          copies: (
            await c.query<CopyRow>(
              `SELECT ${columns} FROM kompass.shared_assessments WHERE workspace_id=$1 ORDER BY published_at DESC,id`,
              [workspace],
            )
          ).rows.map(copyDto),
        };
      });
    },
    published(actor: string) {
      return withActor(pool, actor, async (c) => ({
        copies: (
          await c.query<CopyRow>(
            `SELECT ${columns} FROM kompass.shared_assessments WHERE author_id=$1 ORDER BY published_at DESC,id`,
            [actor],
          )
        ).rows.map(copyDto),
      }));
    },
    revoke(actor: string, id: string) {
      return withActor(pool, actor, async (c) => {
        const result = await c.query(
          'DELETE FROM kompass.shared_assessments WHERE id=$1 AND author_id=$2',
          [id, actor],
        );
        if (!result.rowCount) throw new Error('NOT_FOUND');
        return { ok: true };
      });
    },
  };
}
