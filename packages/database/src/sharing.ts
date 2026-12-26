import type pg from 'pg';
import { withActor } from './groups';
import { requireWorkspace } from './planning';
import { readAssessments } from './assessments';
import {
  sharedField,
  type ShareInput,
  type DirectShareInput,
} from '@kompass/contracts/planning';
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
const directColumns =
  columns + ',recipient_id AS "recipientId",recipient_name AS "recipientName"';
interface DirectedRow extends CopyRow {
  recipientId: string;
  recipientName: string;
}
const copyDto = <T extends CopyRow>(row: T) => ({
  ...row,
  publishedAt: row.publishedAt.toISOString(),
});
export function createSharingStore(pool: pg.Pool) {
  return {
    publish(
      actor: string,
      workspace: string,
      assessmentId: string,
      input: ShareInput | DirectShareInput,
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
          await c.query<{ kind: string; name: string; group_id: string }>(
            'SELECT w.kind,g.name,w.group_id FROM kompass.workspaces w LEFT JOIN kompass.groups g ON g.id=w.group_id WHERE w.id=$1',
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
        const values = [
          actor,
          author.display_name,
          destination.name,
          input.title,
          assessment.assessedOn,
          JSON.stringify(entries),
        ];
        if ('recipientId' in input) {
          const recipient = (
            await c.query<{ display_name: string }>(
              'SELECT display_name FROM kompass.group_member_names($1) WHERE user_id=$2 AND user_id<>$3',
              [destination.group_id, input.recipientId, actor],
            )
          ).rows[0];
          if (!recipient) throw new Error('NOT_FOUND');
          if (recipient.display_name !== input.expectedRecipientName)
            throw new Error('PREVIEW_CHANGED');
          try {
            const result = await c.query<DirectedRow>(
              `INSERT INTO kompass.directed_assessments(group_id,author_id,author_name,destination_name,title,assessed_on,entries,recipient_id,recipient_name)
               VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${directColumns}`,
              [
                destination.group_id,
                ...values,
                input.recipientId,
                recipient.display_name,
              ],
            );
            return copyDto(result.rows[0]!);
          } catch (error) {
            if ((error as { code?: string }).code === '23503')
              throw new Error('NOT_FOUND', { cause: error });
            throw error;
          }
        }
        const row = (
          await c.query<CopyRow>(
            `INSERT INTO kompass.shared_assessments(workspace_id,author_id,author_name,destination_name,title,assessed_on,entries) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING ${columns}`,
            [input.destinationWorkspaceId, ...values],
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
    directed(actor: string, workspace: string) {
      return withActor(pool, actor, async (c) => {
        const scope = (
          await c.query<{ kind: string; group_id: string | null }>(
            'SELECT kind,group_id FROM kompass.workspaces WHERE id=$1',
            [workspace],
          )
        ).rows[0];
        if (!scope) throw new Error('NOT_FOUND');
        const sent = scope.kind === 'personal';
        const result = await c.query<DirectedRow>(
          `SELECT ${directColumns} FROM kompass.directed_assessments
           WHERE ${sent ? 'author_id=$1' : 'group_id=$1 AND $2 IN (author_id,recipient_id)'}
           ORDER BY published_at DESC,id`,
          sent ? [actor] : [scope.group_id, actor],
        );
        return { copies: result.rows.map(copyDto) };
      });
    },
    revokeDirect(actor: string, id: string) {
      return withActor(pool, actor, async (c) => {
        const result = await c.query(
          'DELETE FROM kompass.directed_assessments WHERE id=$1 AND author_id=$2',
          [id, actor],
        );
        if (!result.rowCount) throw new Error('NOT_FOUND');
        return { ok: true };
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
