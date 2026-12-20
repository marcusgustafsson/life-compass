import type pg from 'pg';
import { withActor } from './groups';
interface WorkspaceSummary {
  id: string;
  kind: 'personal' | 'group';
  name: string | null;
  role: 'owner' | 'member';
  groupId: string | null;
  memberCount: number;
}
export function createOverviewStore(pool: pg.Pool) {
  return {
    read(
      actor: string,
      id?: string,
    ): Promise<{ workspaces: WorkspaceSummary[] }> {
      return withActor(pool, actor, async (client) => {
        // One statement keeps workspace visibility and member counts on one snapshot.
        const result = await client.query<WorkspaceSummary>(
          `
          SELECT w.id,w.kind,g.name,
            CASE WHEN w.kind='personal' OR g.owner_id=$1 THEN 'owner' ELSE 'member' END AS role,
            w.group_id AS "groupId",
            CASE WHEN w.kind='personal' THEN 1 ELSE
              (SELECT count(*)::int FROM kompass.group_members m WHERE m.group_id=w.group_id)
            END AS "memberCount"
          FROM kompass.workspaces w LEFT JOIN kompass.groups g ON g.id=w.group_id
          WHERE ($2::uuid IS NULL OR w.id=$2) AND (
            (w.kind='personal' AND w.owner_id=$1) OR
            (w.kind='group' AND EXISTS(SELECT 1 FROM kompass.group_members m WHERE m.group_id=w.group_id AND m.user_id=$1))
          ) ORDER BY CASE WHEN w.kind='personal' THEN 0 ELSE 1 END,g.name,w.id`,
          [actor, id ?? null],
        );
        if (id && result.rowCount === 0) throw new Error('NOT_FOUND');
        return { workspaces: result.rows };
      });
    },
  };
}
