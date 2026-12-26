import type pg from 'pg';
import type { Handoff } from '@kompass/contracts/calendar';
import {
  handoffSchedule,
  handoffWeek,
  type HandoffUpdate,
} from '@kompass/contracts/handoffs';
import { weekRange } from '@kompass/contracts/weekly';
import { withActor } from './groups';
import { workspaceAssignees } from './planning';

export async function readHandoffs(
  c: pg.PoolClient,
  w: string,
  from: string,
  to: string,
) {
  return (
    await c.query<Handoff>(
      `SELECT day::text AS date,kind,assignee_id AS "assigneeId",recorded_name AS name,local_time AS time
 FROM kompass.handoffs WHERE workspace_id=$1 AND day>=$2 AND day<$3 ORDER BY day,kind`,
      [w, from, to],
    )
  ).rows;
}
async function household(c: pg.PoolClient, w: string) {
  await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
  if (
    !(
      await c.query(
        "SELECT 1 FROM kompass.workspaces WHERE id=$1 AND kind='group'",
        [w],
      )
    ).rowCount
  )
    throw new Error('NOT_FOUND');
  return workspaceAssignees(c, w);
}
export function createHandoffStore(pool: pg.Pool) {
  return {
    read(actor: string, w: string, week: string) {
      return withActor(pool, actor, async (c) => {
        const members = await household(c, w);
        const rows = (
          await c.query<{ week: string; version: number }>(
            `SELECT start_day::text AS week,coalesce(v.version,0) AS version
 FROM (SELECT $2::date+i*7 AS start_day FROM generate_series(-1,3) i) days
 LEFT JOIN kompass.handoff_weeks v ON v.workspace_id=$1 AND v.week_start=start_day
 WHERE start_day >= date '1900-01-01' AND start_day+6<=date '2200-12-31' ORDER BY start_day`,
            [w, week],
          )
        ).rows;
        const slots = await readHandoffs(
          c,
          w,
          rows[0]!.week,
          weekRange(rows.at(-1)!.week).toExclusive,
        );
        return handoffSchedule.parse({
          members,
          weeks: rows.map((row) => ({
            ...row,
            slots: slots.filter(
              (s) =>
                s.date >= row.week && s.date <= weekRange(row.week).lastDate,
            ),
          })),
        });
      });
    },
    save(actor: string, w: string, week: string, input: HandoffUpdate) {
      return withActor(pool, actor, async (c) => {
        const members = await household(c, w);
        const version =
          (
            await c.query(
              'SELECT version FROM kompass.handoff_weeks WHERE workspace_id=$1 AND week_start=$2',
              [w, week],
            )
          ).rows[0]?.version ?? 0;
        if (version !== input.expectedVersion) throw new Error('CONFLICT');
        const { lastDate, toExclusive } = weekRange(week);
        const slots = input.slots.map((slot) => {
          const person = members.find((p) => p.id === slot.assigneeId);
          if (
            slot.date < week ||
            slot.date > lastDate ||
            (slot.assigneeId && !person)
          )
            throw new Error('INVALID_INPUT');
          return { ...slot, name: person?.name ?? null };
        });
        await c.query(
          version
            ? 'UPDATE kompass.handoff_weeks SET version=version+1 WHERE workspace_id=$1 AND week_start=$2'
            : 'INSERT INTO kompass.handoff_weeks(workspace_id,week_start) VALUES ($1,$2)',
          [w, week],
        );
        await c.query(
          'DELETE FROM kompass.handoffs WHERE workspace_id=$1 AND week_start=$2',
          [w, week],
        );
        if (slots.length)
          await c.query(
            `INSERT INTO kompass.handoffs(workspace_id,week_start,day,kind,assignee_id,recorded_name,local_time)
 SELECT $1,$2,s.date,s.kind,s."assigneeId",s.name,s.time FROM jsonb_to_recordset($3::jsonb) AS s(date date,kind text,"assigneeId" uuid,name text,time text)`,
            [w, week, JSON.stringify(slots)],
          );
        return handoffWeek.parse({
          week,
          version: version + 1,
          slots: await readHandoffs(c, w, week, toExclusive),
        });
      });
    },
  };
}
