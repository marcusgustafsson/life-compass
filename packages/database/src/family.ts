import type pg from 'pg';
import type { FamilyOccasion } from '@kompass/contracts/annual';
import type {
  FamilyCreate,
  FamilyEdit,
  FamilyLink,
  FamilyRemove,
  FamilyActivity,
  FamilyView,
} from '@kompass/contracts/family';
import { withActor } from './groups';
import { saveEventInTransaction } from './calendar';
import { expectVersion } from './annual';

type Client = pg.PoolClient;
// Both calendar end boundaries are exclusive. Use the household's local dates for timed events.
const eventDates = `e.id AS "eventId",e.title,
 coalesce(e.start_date,timezone(w.time_zone,e.start_at)::date)::text AS "startDate",
 coalesce(e.end_date-1,timezone(w.time_zone,e.end_at-interval '1 microsecond')::date)::text AS "lastDate"`;
const dates = eventDates + ',f.kind';
export async function readRecurringYear(c: Client, w: string, year: number) {
  return (
    await c.query(
      `SELECT * FROM (SELECT ${eventDates} FROM kompass.recurrence_occurrences o
 JOIN kompass.calendar_events e ON (e.workspace_id,e.id)=(o.workspace_id,o.event_id)
 JOIN kompass.workspaces w ON w.id=o.workspace_id WHERE o.workspace_id=$1 AND NOT o.withdrawn AND NOT e.archived
 AND NOT EXISTS(SELECT 1 FROM kompass.family_activities f WHERE (f.workspace_id,f.event_id)=(o.workspace_id,o.event_id))) events
 WHERE "startDate" <= $2 AND "lastDate" >= $3 ORDER BY "startDate","eventId"`,
      [w, year + '-12-31', year + '-01-01'],
    )
  ).rows;
}
const source = `FROM kompass.family_activities f
 JOIN kompass.calendar_events e ON (e.workspace_id,e.id)=(f.workspace_id,f.event_id)
 JOIN kompass.workspaces w ON w.id=f.workspace_id WHERE f.workspace_id=$1`;

export async function readFamilyYear(c: Client, w: string, year: number) {
  return (
    await c.query<FamilyOccasion>(
      `SELECT * FROM (SELECT ${dates} ${source} AND NOT e.archived) AS occasions
 WHERE "startDate" <= $2 AND "lastDate" >= $3 ORDER BY "startDate","eventId"`,
      [w, year + '-12-31', year + '-01-01'],
    )
  ).rows;
}

async function readFamily(c: Client, w: string): Promise<FamilyView> {
  const items = (
    await c.query<{ kind: string; title: string }>(
      `SELECT kind,title FROM kompass.compass_items WHERE workspace_id=$1 AND kind IN ('vision','value') AND NOT archived ORDER BY title,id`,
      [w],
    )
  ).rows;
  const answer = await c.query(
    `SELECT (SELECT entry->>'meaning' FROM jsonb_array_elements(answers->'entries') entry WHERE entry->>'title'='values' LIMIT 1) AS parenting
 FROM kompass.exercise_sessions WHERE workspace_id=$1 AND kind='parenting' AND completed_at IS NOT NULL ORDER BY completed_at DESC,id LIMIT 1`,
    [w],
  );
  return {
    visions: items.filter((i) => i.kind === 'vision').map((i) => i.title),
    values: items.filter((i) => i.kind === 'value').map((i) => i.title),
    parenting: answer.rows[0]?.parenting ?? '',
    projects: (
      await c.query<{ id: string; title: string }>(
        'SELECT id,title FROM kompass.projects WHERE workspace_id=$1 AND NOT archived ORDER BY title,id',
        [w],
      )
    ).rows,
    activities: (
      await c.query<FamilyActivity>(
        `SELECT ${dates},e.version AS "eventVersion",f.version,e.archived,f.project_id AS "projectId",f.highlight ${source} ORDER BY "startDate",e.title,e.id`,
        [w],
      )
    ).rows,
  };
}

async function checkProject(c: Client, w: string, id: string | null) {
  if (
    id &&
    !(
      await c.query(
        'SELECT id FROM kompass.projects WHERE workspace_id=$1 AND id=$2 AND NOT archived',
        [w, id],
      )
    ).rowCount
  )
    throw new Error('INVALID_INPUT');
}
async function checkActivity(
  c: Client,
  w: string,
  eventId: string,
  input: FamilyRemove,
) {
  const row = (
    await c.query(
      `SELECT f.version,e.version AS "eventVersion",f.project_id AS "projectId" ${source} AND f.event_id=$2`,
      [w, eventId],
    )
  ).rows[0];
  expectVersion(row ?? null, input.expectedVersion);
  if (row.eventVersion !== input.expectedEventVersion)
    throw new Error('CONFLICT');
  return row.projectId as string | null;
}

export function createFamilyStore(pool: pg.Pool) {
  function household<T>(
    actor: string,
    w: string,
    action: (c: Client) => Promise<T>,
  ) {
    return withActor(pool, actor, async (c) => {
      await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
      if (
        !(
          await c.query(
            "SELECT id FROM kompass.workspaces WHERE id=$1 AND kind='group'",
            [w],
          )
        ).rowCount
      )
        throw new Error('NOT_FOUND');
      return action(c);
    });
  }
  return {
    read: (actor: string, w: string) =>
      household(actor, w, (c) => readFamily(c, w)),
    add: (actor: string, w: string, input: FamilyCreate | FamilyLink) =>
      household(actor, w, async (c) => {
        let eventId: string;
        if ('requestId' in input) {
          const previous = (
            await c.query(
              'SELECT event_id FROM kompass.family_activities WHERE workspace_id=$1 AND request_id=$2',
              [w, input.requestId],
            )
          ).rows[0];
          if (previous) return { eventId: previous.event_id };
          await checkProject(c, w, input.projectId);
          const saved = await saveEventInTransaction(c, w, {
            title: input.title,
            kind: 'all_day',
            startDate: input.startDate,
            endDate: new Date(Date.parse(input.lastDate) + 86400000)
              .toISOString()
              .slice(0, 10),
            description: '',
            location: '',
            category: 'activity',
            participantIds: [],
          });
          eventId = saved.id;
        } else {
          eventId = input.eventId;
          const event = (
            await c.query(
              'SELECT version FROM kompass.calendar_events WHERE workspace_id=$1 AND id=$2 AND NOT archived',
              [w, eventId],
            )
          ).rows[0];
          expectVersion(event ?? null, input.expectedEventVersion);
          await checkProject(c, w, input.projectId);
        }
        const result = await c.query(
          'INSERT INTO kompass.family_activities(workspace_id,event_id,request_id,kind,project_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
          [
            w,
            eventId,
            'requestId' in input ? input.requestId : null,
            input.kind,
            input.projectId,
          ],
        );
        if (!result.rowCount) throw new Error('CONFLICT');
        return { eventId };
      }),
    edit: (actor: string, w: string, eventId: string, input: FamilyEdit) =>
      household(actor, w, async (c) => {
        const old = await checkActivity(c, w, eventId, input);
        if (input.projectId !== old) await checkProject(c, w, input.projectId);
        await c.query(
          'UPDATE kompass.family_activities SET kind=$3,project_id=$4,highlight=$5,version=version+1 WHERE workspace_id=$1 AND event_id=$2',
          [w, eventId, input.kind, input.projectId, input.highlight],
        );
        return { eventId };
      }),
    remove: (actor: string, w: string, eventId: string, input: FamilyRemove) =>
      household(actor, w, async (c) => {
        await checkActivity(c, w, eventId, input);
        await c.query(
          'DELETE FROM kompass.family_activities WHERE workspace_id=$1 AND event_id=$2',
          [w, eventId],
        );
        return { ok: true };
      }),
  };
}
