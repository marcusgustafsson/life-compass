import { readHandoffs } from './handoffs';
import type pg from 'pg';
import {
  eventSchema,
  type EventInput,
  type CalendarEvent,
  type CalendarQuery,
} from '@kompass/contracts/calendar';
import { withActor } from './groups';
import { workspaceAssignees } from './planning';
import { expectVersion } from './annual';
import { readTasks } from './everyday';
import { readMilestones } from './milestones';
import { localDate } from './annual-metrics';
import {
  calendarIntervals,
  calendarDisplay,
  calendarDays,
  resolveEventTime,
} from './calendar-time';
const columns = `(SELECT series_id FROM kompass.recurrence_occurrences o WHERE o.workspace_id=e.workspace_id AND o.event_id=e.id) AS "seriesId",(SELECT scheduled_date::text FROM kompass.recurrence_occurrences o WHERE o.workspace_id=e.workspace_id AND o.event_id=e.id) AS "occurrenceDate",e.id,e.workspace_id AS "workspaceId",e.title,e.description,e.location,e.category,e.kind,e.start_date::text AS "startDate",e.end_date::text AS "endDate",to_char(e.local_start,'YYYY-MM-DD"T"HH24:MI') AS "localStart",e.time_zone AS "timeZone",e.duration_minutes AS "durationMinutes",e.disambiguation,e.start_at AS "startAt",e.end_at AS "endAt",e.archived,e.version,(SELECT time_zone FROM kompass.workspaces WHERE id=e.workspace_id) AS "displayZone",
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.user_id,'name',p.recorded_name) ORDER BY p.user_id) FROM kompass.calendar_event_participants p WHERE p.workspace_id=e.workspace_id AND p.event_id=e.id),'[]'::jsonb) AS participants`;
async function readEvents(
  c: pg.PoolClient,
  w: string,
  selection: { id: string } | { range: CalendarQuery; timeZone: string },
): Promise<CalendarEvent[]> {
  const values: string[] = [w];
  let filter: string;
  if ('id' in selection) {
    values.push(selection.id);
    filter = 'AND e.id=$2';
  } else {
    const { range, timeZone } = selection,
      intervals = calendarIntervals(range.from, range.to, timeZone);
    values.push(range.from, range.to, JSON.stringify(intervals));
    filter = `AND ((e.kind='all_day' AND e.start_date<$3::date AND e.end_date>$2::date) OR
      (e.kind='timed' AND EXISTS (SELECT 1 FROM jsonb_to_recordset($4::jsonb) AS bounds("startAt" timestamptz,"endAt" timestamptz) WHERE e.start_at<bounds."endAt" AND e.end_at>bounds."startAt")))`;
  }
  const result = await c.query(
    `SELECT ${columns} FROM kompass.calendar_events e WHERE e.workspace_id=$1 ${filter} ORDER BY e.id LIMIT 1001`,
    values,
  );
  return result.rows.map((row) =>
    eventSchema.parse({
      ...row,
      ...(row.kind === 'timed'
        ? {
            display: calendarDisplay(
              row.startAt.toISOString(),
              row.endAt.toISOString(),
              row.displayZone,
            ),
          }
        : {}),
      startAt: row.startAt?.toISOString(),
      endAt: row.endAt?.toISOString(),
    }),
  );
}
export function createCalendarStore(pool: pg.Pool, now = () => new Date()) {
  return {
    context(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        const row = (
          await c.query(
            'SELECT time_zone FROM kompass.workspaces WHERE id=$1',
            [w],
          )
        ).rows[0];
        if (!row) throw new Error('NOT_FOUND');
        return {
          timeZone: row.time_zone,
          asOf: localDate(now(), row.time_zone),
        };
      });
    },
    get(actor: string, w: string, id: string) {
      return withActor(pool, actor, async (c) => {
        const event = (await readEvents(c, w, { id }))[0];
        if (!event) throw new Error('NOT_FOUND');
        return event;
      });
    },
    view(actor: string, w: string, range: CalendarQuery) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const calendar = await readCalendarProjection(c, w, range, now());
        const dinners = (
          await c.query(
            `SELECT m.day::text AS date,m.kind,coalesce(v.content->>'title',m.title) AS title
           FROM kompass.planned_meals m LEFT JOIN kompass.meal_recipe_versions v
           ON (v.workspace_id,v.recipe_id,v.version)=(m.workspace_id,m.recipe_id,m.recipe_version)
           WHERE m.workspace_id=$1 AND m.day>=$2 AND m.day<$3 AND m.meal_type='dinner'
           ORDER BY m.day`,
            [w, range.from, range.to],
          )
        ).rows;
        const handoffs = await readHandoffs(c, w, range.from, range.to);
        if (
          handoffs.length +
            calendar.tasks.length +
            calendar.events.length +
            calendar.milestones.length +
            dinners.length >
          1000
        )
          throw new Error('RANGE_TOO_LARGE');
        return { ...calendar, dinners, handoffs };
      });
    },
    save(
      actor: string,
      w: string,
      input: EventInput,
      id?: string,
      expectedVersion?: number,
      archived = false,
    ) {
      return withActor(pool, actor, (c) =>
        saveEventInTransaction(c, w, input, id, expectedVersion, archived),
      );
    },
  };
}

// Caller holds the workspace lock so this projection can join a larger snapshot.
export async function readCalendarProjection(
  c: pg.PoolClient,
  w: string,
  range: CalendarQuery,
  instant: Date,
) {
  const row = (
    await c.query('SELECT time_zone FROM kompass.workspaces WHERE id=$1', [w])
  ).rows[0];
  if (!row) throw new Error('NOT_FOUND');
  const timeZone: string = row.time_zone;
  const events = await readEvents(c, w, { range, timeZone });
  const tasks = await readTasks(c, w, range);
  const milestones = await readMilestones(c, w, undefined, range);
  if (events.length + tasks.length + milestones.length > 1000)
    throw new Error('RANGE_TOO_LARGE');
  return {
    days: calendarDays(range.from, range.to, timeZone),
    events,
    tasks,
    milestones,
    assignees: await workspaceAssignees(c, w),
    timeZone,
    asOf: localDate(instant, timeZone),
    ...range,
  };
}

export async function validateEventReferences(
  c: pg.PoolClient,
  w: string,
  input: EventInput,
  old?: CalendarEvent,
) {
  const choices = await workspaceAssignees(c, w);
  const participants = input.participantIds.map((id) => {
    const recorded = old?.participants.find((p) => p.id === id);
    const current = choices.find((p) => p.id === id);
    if (!recorded && !current) throw new Error('INVALID_INPUT');
    return recorded ?? current!;
  });

  return participants;
}
export async function saveEventInTransaction(
  c: pg.PoolClient,
  w: string,
  input: EventInput,
  id?: string,
  expectedVersion?: number,
  archived = false,
) {
  await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
  const old = id ? (await readEvents(c, w, { id }))[0] : undefined;
  if (id) expectVersion(old ?? null, expectedVersion!);
  const participants = await validateEventReferences(c, w, input, old);
  const time = resolveEventTime(input, old);
  const values = [
    w,
    input.title,
    input.description,
    input.location,
    input.category,
    time.kind,
    time.kind === 'all_day' ? time.startDate : null,
    time.kind === 'all_day' ? time.endDate : null,
    time.kind === 'timed' ? time.localStart : null,
    time.kind === 'timed' ? time.timeZone : null,
    time.kind === 'timed' ? time.durationMinutes : null,
    time.kind === 'timed' ? time.disambiguation : null,
    time.kind === 'timed' ? time.startAt : null,
    time.kind === 'timed' ? time.endAt : null,
  ];
  const saved = (
    await c.query(
      id
        ? 'UPDATE kompass.calendar_events SET title=$2,description=$3,location=$4,category=$5,kind=$6,start_date=$7,end_date=$8,local_start=$9,time_zone=$10,duration_minutes=$11,disambiguation=$12,start_at=$13,end_at=$14,archived=$15,version=version+1 WHERE workspace_id=$1 AND id=$16 RETURNING id'
        : 'INSERT INTO kompass.calendar_events(workspace_id,title,description,location,category,kind,start_date,end_date,local_start,time_zone,duration_minutes,disambiguation,start_at,end_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id',
      id ? [...values, archived, id] : values,
    )
  ).rows[0];
  await c.query(
    'DELETE FROM kompass.calendar_event_participants WHERE workspace_id=$1 AND event_id=$2 AND NOT(user_id=ANY($3::uuid[]))',
    [w, saved.id, input.participantIds],
  );
  const added = participants.filter(
    (participant) => !old?.participants.some((p) => p.id === participant.id),
  );
  if (added.length)
    await c.query(
      'INSERT INTO kompass.calendar_event_participants(workspace_id,event_id,user_id,recorded_name) SELECT $1,$2,p.id,p.name FROM unnest($3::uuid[],$4::text[]) AS p(id,name)',
      [w, saved.id, added.map((p) => p.id), added.map((p) => p.name)],
    );
  return (await readEvents(c, w, { id: saved.id }))[0]!;
}
