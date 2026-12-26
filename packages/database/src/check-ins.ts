import type pg from 'pg';
import {
  checkInCommand,
  journal,
  latestView,
  type CheckInCommand,
} from '@kompass/contracts/check-ins';
import { withActor } from './groups';
import { localDate } from './annual-metrics';

async function today(c: pg.PoolClient, actor: string) {
  const { rows } = await c.query(
    'SELECT time_zone FROM kompass.workspaces WHERE owner_id=$1',
    [actor],
  );
  if (!rows[0]) throw new Error('NOT_FOUND');
  return localDate(new Date(), rows[0].time_zone);
}
const order = 'ORDER BY c.day DESC,c.created_at DESC,c.id DESC';
async function save(c: pg.PoolClient, actor: string, input: CheckInCommand) {
  if ('day' in input && input.day > (await today(c, actor)))
    throw new Error('INVALID_INPUT');
  let id: string, version: number;
  if (input.action === 'create') {
    const result = await c.query(
      'INSERT INTO kompass.check_ins(owner_id,day,mood,energy,needs,note) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,version',
      [actor, input.day, input.mood, input.energy, input.needs, input.note],
    );
    ({ id, version } = result.rows[0]);
  } else {
    id = input.id;
    const current = await c.query(
      'SELECT version FROM kompass.check_ins WHERE id=$1 AND owner_id=$2 FOR UPDATE',
      [id, actor],
    );
    if (!current.rows[0]) throw new Error('NOT_FOUND');
    if (current.rows[0].version !== input.expectedVersion)
      throw new Error('CONFLICT');
    if (input.action === 'delete') {
      await c.query(
        'DELETE FROM kompass.check_ins WHERE id=$1 AND owner_id=$2',
        [id, actor],
      );
      return { id };
    }
    // A failed replacement rolls back the deletion and version change together.
    await c.query(
      'DELETE FROM kompass.check_in_grants WHERE entry_id=$1 AND owner_id=$2',
      [id, actor],
    );
    version = input.expectedVersion + 1;
    if (input.action === 'edit') {
      await c.query(
        'UPDATE kompass.check_ins SET version=$3,day=$4,mood=$5,energy=$6,needs=$7,note=$8 WHERE id=$1 AND owner_id=$2',
        [
          id,
          actor,
          version,
          input.day,
          input.mood,
          input.energy,
          input.needs,
          input.note,
        ],
      );
    } else
      await c.query(
        'UPDATE kompass.check_ins SET version=$3 WHERE id=$1 AND owner_id=$2',
        [id, actor, version],
      );
  }
  if ('share' in input && input.share) {
    const { groupId, recipientId } = input.share;
    if (actor === recipientId) throw new Error('NOT_FOUND');
    // Membership RLS checks the author. Both membership FKs also serialize concurrent removal.
    const grant = await c.query(
      `INSERT INTO kompass.check_in_grants(owner_id,entry_id,version,group_id,recipient_id)
 SELECT $1,$2,$3,group_id,user_id FROM kompass.group_members WHERE group_id=$4 AND user_id=$5 AND kompass.is_group_member(group_id)`,
      [actor, id, version, groupId, recipientId],
    );
    if (!grant.rowCount) throw new Error('NOT_FOUND');
  }
  return { id };
}
export function createCheckInStore(pool: pg.Pool) {
  return {
    read(actor: string) {
      return withActor(pool, actor, async (c) => {
        const day = await today(c, actor);
        const { rows: recipients } = await c.query(
          `SELECT g.id AS "groupId",g.name AS "groupName",m.user_id AS "recipientId",m.display_name AS name
 FROM kompass.groups g CROSS JOIN LATERAL kompass.group_member_names(g.id) m
 WHERE m.user_id<>$1 ORDER BY g.name,g.id,m.display_name,m.user_id`,
          [actor],
        );
        const { rows: entries } = await c.query(
          `SELECT c.id,c.day::text,c.mood,c.energy,c.needs,c.note,c.version,
 CASE WHEN s.entry_id IS NOT NULL THEN json_build_object('groupId',s.group_id,'recipientId',s.recipient_id) END AS share
 FROM kompass.check_ins c LEFT JOIN kompass.check_in_grants s ON s.entry_id=c.id WHERE c.owner_id=$1 ${order}`,
          [actor],
        );
        return journal.parse({
          actorId: actor,
          today: day,
          recipients,
          entries,
        });
      });
    },
    latest(actor: string, workspace?: string) {
      return withActor(pool, actor, async (c) => {
        const group = workspace
          ? (
              await c.query(
                'SELECT group_id FROM kompass.workspaces WHERE id=$1',
                [workspace],
              )
            ).rows[0]
          : null;
        if (workspace && !group) throw new Error('NOT_FOUND');
        const own = group?.group_id
          ? null
          : ((
              await c.query(
                `SELECT c.day::text,c.mood,c.energy,c.needs FROM kompass.check_ins c WHERE c.owner_id=$1 ${order} LIMIT 1`,
                [actor],
              )
            ).rows[0] ?? null);
        const shared =
          workspace && !group.group_id
            ? []
            : (
                await c.query('SELECT * FROM kompass.directed_check_ins($1)', [
                  group?.group_id ?? null,
                ])
              ).rows;
        return latestView.parse({ actorId: actor, own, shared });
      });
    },
    async write(actor: string, command: CheckInCommand) {
      const input = checkInCommand.parse(command);
      try {
        return await withActor(pool, actor, (c) => save(c, actor, input));
      } catch (error) {
        if ((error as { code?: string }).code === '23503')
          throw new Error('NOT_FOUND', { cause: error });
        throw error;
      }
    },
  };
}
