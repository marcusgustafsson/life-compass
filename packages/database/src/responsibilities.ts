import type pg from 'pg';
import {
  boardSchema,
  disclosures,
  householdView,
  type HouseholdChange,
  type Board,
} from '@kompass/contracts/responsibilities';
import { normalizeWeek } from '@kompass/contracts/weekly';
import { localDate } from './annual-metrics';
import { workspaceAssignees } from './planning';
import { withActor } from './groups';
import {
  fresh,
  changeAgreement,
  currentRoles,
} from './responsibility-agreement';

async function household(c: pg.PoolClient, w: string) {
  await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
  const row = (
    await c.query<{ id: string; zone: string }>(
      "SELECT group_id AS id,time_zone AS zone FROM kompass.workspaces WHERE id=$1 AND kind='group'",
      [w],
    )
  ).rows[0];
  if (!row) throw Error('NOT_FOUND');
  return row;
}
async function visibleDisclosures(
  c: pg.PoolClient,
  g: string,
  from: string,
  to: string,
  includeSent: boolean,
) {
  return disclosures.parse(
    (
      await c.query(
        `SELECT author_id AS author,week_start::text AS week,answers AS "values" FROM kompass.household_disclosures WHERE group_id=$1 AND (recipient_id=kompass.actor_id() OR ($4 AND author_id=kompass.actor_id())) AND week_start BETWEEN $2 AND $3 ORDER BY week_start,author_id`,
        [g, from, to, includeSent],
      )
    ).rows,
  );
}
async function record(
  c: pg.PoolClient,
  g: string,
  actor: string,
  input: Extract<HouseholdChange, { kind: 'answer' }>,
  members: Set<string>,
  board: Board,
  weeks: string[],
) {
  const { week, expectedVersion, recipient, values, shared } = input;
  if (
    !!recipient !== !!shared.length ||
    (recipient && (!members.has(recipient) || recipient === actor)) ||
    new Set(shared).size !== shared.length ||
    shared.some((k) => !values[k]) ||
    (values.area && !board.areas.some((a) => a.id === values.area))
  )
    throw Error('INVALID_INPUT');
  const key = [g, actor, week];
  const current = (
    await c.query(
      'SELECT version FROM kompass.household_answers WHERE group_id=$1 AND author_id=$2 AND week_start=$3',
      key,
    )
  ).rows[0];
  if (!current && !weeks.includes(week)) throw Error('INVALID_INPUT');
  if ((current?.version ?? 0) !== expectedVersion) throw Error('CONFLICT');
  // Keep a version tombstone when clearing the last value to reject stale re-sharing.
  await c.query(
    `INSERT INTO kompass.household_answers(group_id,author_id,week_start,version,answers) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(group_id,author_id,week_start) DO UPDATE SET version=excluded.version,answers=excluded.answers`,
    [...key, expectedVersion + 1, values],
  );
  await c.query(
    'DELETE FROM kompass.household_disclosures WHERE group_id=$1 AND author_id=$2 AND week_start=$3',
    key,
  );
  if (recipient)
    await c.query(
      'INSERT INTO kompass.household_disclosures(group_id,author_id,week_start,recipient_id,answers) VALUES($1,$2,$3,$4,$5)',
      [
        ...key,
        recipient,
        Object.fromEntries(shared.map((k) => [k, values[k]])),
      ],
    );
}
export function createResponsibilityStore(
  pool: pg.Pool,
  now = () => new Date(),
) {
  return {
    shared(actor: string, w: string, week: string) {
      return withActor(pool, actor, async (c) => {
        const { id } = await household(c, w);
        const rows = await visibleDisclosures(c, id, week, week, true);
        if (!rows.some((row) => row.values.area)) return rows;
        const saved = (
          await c.query(
            'SELECT areas FROM kompass.household_boards WHERE group_id=$1',
            [id],
          )
        ).rows[0];
        const areas: Board['areas'] = saved?.areas ?? fresh().areas;
        return rows.map((row) => {
          const match = areas.find((a) => a.id === row.values.area);
          return match ? { ...row, areaName: match.name } : row;
        });
      });
    },
    view(actor: string, w: string, input?: HouseholdChange) {
      return withActor(pool, actor, async (c) => {
        const { id: g, zone } = await household(c, w);
        const week = normalizeWeek(localDate(now(), zone));
        const weeks = [-3, -2, -1, 0].map((offset) =>
          new Date(Date.parse(week) + offset * 604800000)
            .toISOString()
            .slice(0, 10),
        );
        const members: { id: string; name: string }[] =
          await workspaceAssignees(c, w);
        const ids = new Set(members.map((m) => m.id));
        const saved = (
          await c.query(
            'SELECT areas,draft,last_review AS last,version FROM kompass.household_boards WHERE group_id=$1',
            [g],
          )
        ).rows[0];
        let board = saved ? boardSchema.parse(saved) : fresh();
        board.areas = board.areas.map((a) => ({
          ...a,
          roles: currentRoles(a.roles, ids),
        }));
        if (input?.kind === 'answer')
          await record(c, g, actor, input, ids, board, weeks);
        else if (input) {
          board = changeAgreement(board, input, ids);
          await c.query(
            `INSERT INTO kompass.household_boards(group_id,version,areas,draft,last_review) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(group_id) DO UPDATE SET version=excluded.version,areas=excluded.areas,draft=excluded.draft,last_review=excluded.last_review`,
            [
              g,
              board.version,
              JSON.stringify(board.areas),
              board.draft,
              board.last ? JSON.stringify(board.last) : null,
            ],
          );
          if (input.kind === 'area' || input.kind === 'confirm')
            await c.query(
              'INSERT INTO kompass.household_snapshots(group_id,version,week_start,areas) VALUES($1,$2,$3,$4)',
              [g, board.version, week, JSON.stringify(board.areas)],
            );
        }
        const past = (
          await c.query(
            `SELECT DISTINCT ON(week_start) week_start::text AS week,areas FROM kompass.household_snapshots WHERE group_id=$1 AND week_start<$2 ORDER BY week_start DESC,version DESC LIMIT 3`,
            [g, week],
          )
        ).rows.reverse();
        const own = (
          await c.query(
            `SELECT a.week_start::text AS week,a.answers AS "values",a.version,d.recipient_id AS recipient,ARRAY(SELECT jsonb_object_keys(d.answers)) AS shared FROM kompass.household_answers a LEFT JOIN kompass.household_disclosures d USING(group_id,author_id,week_start) WHERE a.group_id=$1 AND a.author_id=$2 AND (a.week_start BETWEEN $3 AND $4 OR a.answers <> '{}'::jsonb) ORDER BY a.week_start`,
            [g, actor, weeks[0], week],
          )
        ).rows;
        return householdView.parse({
          members,
          week,
          weeks,
          timeZone: zone,
          board,
          past,
          own,
          received: await visibleDisclosures(c, g, weeks[0]!, week, false),
        });
      });
    },
  };
}
