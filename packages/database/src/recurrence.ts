import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import {
  recurrenceChangeInput,
  recurrenceChangePreview,
  recurrenceChange,
  type RecurrenceChangeInput,
  type RecurrenceChange,
  type RecurrenceChangePreview,
  recurrenceInput,
  recurrenceAnchor,
  recurrenceCreate,
  recurrencePreview,
  seriesSchema,
  type RecurrenceInput,
  type RecurrenceCreate,
  type TaskTemplate,
} from '@kompass/contracts/recurrence';
import { taskInput } from '@kompass/contracts/everyday';
import { withActor } from './groups';
import { localDate } from './annual-metrics';
import { validateTaskReferences, saveTaskInTransaction } from './everyday';
import { validateEventReferences, saveEventInTransaction } from './calendar';
import { expandSeries, type ExpandedSeries } from './recurrence-dates';
const columns = `id,workspace_id AS "workspaceId",kind,template,generation,version,stopped_from::text AS "stoppedFrom",jsonb_build_object('frequency',frequency,'interval',cadence_interval,'until',until_date::text) AS rule`;
async function readSeries(c: pg.PoolClient, w: string, id?: string) {
  const rows = (
    await c.query(
      `SELECT ${columns} FROM kompass.recurrence_series WHERE workspace_id=$1 ${id ? 'AND id=$2' : ''} ORDER BY id`,
      id ? [w, id] : [w],
    )
  ).rows;
  return rows.map((row) => seriesSchema.parse(row));
}
async function context(c: pg.PoolClient, w: string, now: () => Date) {
  const row = (
    await c.query('SELECT time_zone FROM kompass.workspaces WHERE id=$1', [w])
  ).rows[0];
  if (!row) throw new Error('NOT_FOUND');
  return {
    timeZone: row.time_zone as string,
    asOf: localDate(now(), row.time_zone),
  };
}
export function occurrenceTaskInput(template: TaskTemplate) {
  return taskInput.parse({
    ...template,
    status: 'planned',
    parentId: null,
    checklist: template.checklist.map((text) => ({
      id: randomUUID(),
      text,
      done: false,
    })),
  });
}
async function prepare(
  c: pg.PoolClient,
  w: string,
  value: RecurrenceInput,
  now: () => Date,
) {
  const input = recurrenceInput.parse(value),
    settings = await context(c, w, now);
  if (recurrenceAnchor(input) < settings.asOf) throw new Error('INVALID_INPUT');
  if (input.kind === 'task') await validateTaskReferences(c, w, input.template);
  else await validateEventReferences(c, w, input.template);
  const expanded = expandSeries(input);
  if (
    expanded.kind === 'event' &&
    expanded.occurrences.some(
      (row) =>
        row.resolvedTime.kind === 'timed' &&
        localDate(new Date(row.resolvedTime.startAt), settings.timeZone) <
          settings.asOf,
    )
  )
    throw new Error('INVALID_INPUT');
  const preview = recurrencePreview.parse({
    ...settings,
    kind: input.kind,
    occurrences: expanded.occurrences.map((row) => ({
      date: row.date,
      dueDate:
        expanded.kind === 'task'
          ? (row.template as TaskTemplate).dueDate
          : null,
      time: row.resolvedTime ?? null,
    })),
    skipped: expanded.skipped,
  });
  return { input, expanded, preview };
}
async function materialize(
  c: pg.PoolClient,
  w: string,
  id: string,
  generation: number,
  expanded: ExpandedSeries,
  now: () => Date,
) {
  for (const occurrence of expanded.occurrences) {
    const saved =
      expanded.kind === 'task'
        ? await saveTaskInTransaction(
            c,
            w,
            occurrenceTaskInput(occurrence.template as TaskTemplate),
            undefined,
            undefined,
            false,
            now,
          )
        : await saveEventInTransaction(
            c,
            w,
            occurrence.template as Extract<
              RecurrenceInput,
              { kind: 'event' }
            >['template'],
          );
    await c.query(
      'INSERT INTO kompass.recurrence_occurrences(workspace_id,series_id,kind,generation,scheduled_date,task_id,event_id,baseline_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
      [
        w,
        id,
        expanded.kind,
        generation,
        occurrence.date,
        expanded.kind === 'task' ? saved.id : null,
        expanded.kind === 'event' ? saved.id : null,
        saved.version,
      ],
    );
  }
}
async function prepareChange(
  c: pg.PoolClient,
  w: string,
  id: string,
  value: RecurrenceChangeInput,
  now: () => Date,
) {
  const request = recurrenceChangeInput.parse(value),
    series = (await readSeries(c, w, id))[0];
  if (!series) throw new Error('NOT_FOUND');
  if (series.version !== request.expectedVersion) throw new Error('CONFLICT');
  const instant = now(),
    clock = () => instant,
    settings = await context(c, w, clock);
  if (request.from <= settings.asOf) throw new Error('INVALID_INPUT');
  if (
    request.input &&
    (request.input.kind !== series.kind ||
      recurrenceAnchor(request.input) < request.from)
  )
    throw new Error('INVALID_INPUT');
  const rows = (
    await c.query(
      `SELECT coalesce(o.task_id,o.event_id) AS id,o.scheduled_date::text AS date,
    o.baseline_version,o.withdrawn,coalesce(t.version,e.version) AS version,t.status,
    coalesce(t.planned_date,e.start_date)::text AS day,e.start_at
    FROM kompass.recurrence_occurrences o
    LEFT JOIN kompass.tasks t ON t.workspace_id=o.workspace_id AND t.id=o.task_id
    LEFT JOIN kompass.calendar_events e ON e.workspace_id=o.workspace_id AND e.id=o.event_id
    WHERE o.workspace_id=$1 AND o.series_id=$2 AND o.scheduled_date >= $3::date
    AND (NOT o.withdrawn OR NOT coalesce(t.archived,e.archived) OR coalesce(t.version,e.version)<>o.baseline_version+1)
    ORDER BY o.scheduled_date,o.generation LIMIT 1001`,
      [w, series.id, request.from],
    )
  ).rows;
  if (rows.length > 1000) throw new Error('RANGE_TOO_LARGE');
  const cancel: RecurrenceChangePreview['cancel'] = [],
    preserved: RecurrenceChangePreview['preserved'] = [];
  for (const row of rows) {
    const snapshot = {
      id: row.id as string,
      date: row.date as string,
      version: row.version as number,
    };
    const day = row.start_at
      ? localDate(row.start_at, settings.timeZone)
      : row.day;
    const reason =
      (day && day <= settings.asOf) || (row.start_at && row.start_at <= instant)
        ? 'past'
        : row.status === 'completed'
          ? 'completed'
          : row.withdrawn || row.version !== row.baseline_version
            ? 'edited'
            : null;
    if (reason) preserved.push({ ...snapshot, reason });
    else cancel.push(snapshot);
  }
  const reserved = new Set(preserved.map((row) => row.date));
  const prepared = request.input
    ? await prepare(c, w, request.input, clock)
    : null;
  const expanded = prepared?.expanded ?? null;
  if (expanded) {
    expanded.occurrences = expanded.occurrences.filter(
      (row) => !reserved.has(row.date),
    ) as typeof expanded.occurrences;
    // A source-zone date tomorrow can still be workspace today. A future
    // replacement must not introduce new appointments into today's history.
    if (
      expanded.kind === 'event' &&
      expanded.occurrences.some((row) => {
        const time = row.resolvedTime;
        return (
          time.kind === 'timed' &&
          (new Date(time.startAt) <= instant ||
            localDate(new Date(time.startAt), settings.timeZone) <=
              settings.asOf)
        );
      })
    )
      throw new Error('INVALID_INPUT');
  }
  const preview = recurrenceChangePreview.parse({
    ...settings,
    seriesId: series.id,
    version: series.version,
    kind: series.kind,
    from: request.from,
    cancel,
    preserved,
    occurrences:
      expanded?.occurrences.map((row) => ({
        date: row.date,
        dueDate:
          expanded.kind === 'task'
            ? (row.template as TaskTemplate).dueDate
            : null,
        time: row.resolvedTime ?? null,
      })) ?? [],
    skipped: expanded?.skipped ?? [],
  });
  return { request, series, expanded, preview };
}
export function createRecurrenceStore(pool: pg.Pool, now = () => new Date()) {
  return {
    list(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        return {
          ...(await context(c, w, now)),
          series: await readSeries(c, w),
        };
      });
    },
    get(actor: string, w: string, id: string) {
      return withActor(pool, actor, async (c) => {
        const row = (await readSeries(c, w, id))[0];
        if (!row) throw new Error('NOT_FOUND');
        return row;
      });
    },
    preview(actor: string, w: string, input: RecurrenceInput) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        return (await prepare(c, w, input, now)).preview;
      });
    },
    previewChange(
      actor: string,
      w: string,
      id: string,
      value: RecurrenceChangeInput,
    ) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        return (await prepareChange(c, w, id, value, now)).preview;
      });
    },
    change(actor: string, w: string, id: string, value: RecurrenceChange) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const request = recurrenceChange.parse(value),
          seriesId = id.toLowerCase(),
          payload = { ...request, seriesId };
        const previous = (
          await c.query(
            'SELECT series_id,payload FROM kompass.recurrence_requests WHERE workspace_id=$1 AND request_id=$2',
            [w, request.requestId],
          )
        ).rows[0];
        if (previous) {
          if (!isDeepStrictEqual(previous.payload, payload))
            throw new Error('CONFLICT');
          return (await readSeries(c, w, previous.series_id))[0]!;
        }
        const plan = await prepareChange(c, w, seriesId, request, now);
        if (!isDeepStrictEqual(plan.preview, request.expectedPreview))
          throw new Error('PREVIEW_CHANGED');
        if (plan.expanded && !plan.expanded.occurrences.length)
          throw new Error('INVALID_INPUT');
        const ids = plan.preview.cancel.map((row) => row.id),
          table = plan.series.kind === 'task' ? 'tasks' : 'calendar_events',
          column = plan.series.kind === 'task' ? 'task_id' : 'event_id';
        await c.query(
          `UPDATE kompass.${table} SET archived=true,version=version+1 WHERE workspace_id=$1 AND id=ANY($2::uuid[])`,
          [w, ids],
        );
        await c.query(
          `UPDATE kompass.recurrence_occurrences SET withdrawn=true WHERE workspace_id=$1 AND series_id=$2 AND ${column}=ANY($3::uuid[])`,
          [w, seriesId, ids],
        );
        if (plan.expanded)
          await materialize(
            c,
            w,
            seriesId,
            plan.series.generation + 1,
            plan.expanded,
            now,
          );
        const input = request.input;
        if (input)
          await c.query(
            `UPDATE kompass.recurrence_series SET template=$3,frequency=$4,cadence_interval=$5,start_date=$6,until_date=$7,generation=generation+1,version=version+1,stopped_from=NULL WHERE workspace_id=$1 AND id=$2`,
            [
              w,
              seriesId,
              JSON.stringify(input.template),
              input.rule.frequency,
              input.rule.interval,
              recurrenceAnchor(input),
              input.rule.until,
            ],
          );
        else
          await c.query(
            'UPDATE kompass.recurrence_series SET version=version+1,stopped_from=$3 WHERE workspace_id=$1 AND id=$2',
            [w, seriesId, request.from],
          );
        await c.query(
          'INSERT INTO kompass.recurrence_requests(workspace_id,request_id,series_id,payload) VALUES($1,$2,$3,$4)',
          [w, request.requestId, seriesId, JSON.stringify(payload)],
        );
        return (await readSeries(c, w, seriesId))[0]!;
      });
    },
    create(actor: string, w: string, value: RecurrenceCreate) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const request = recurrenceCreate.parse(value);
        const previous = (
          await c.query(
            'SELECT series_id,payload FROM kompass.recurrence_requests WHERE workspace_id=$1 AND request_id=$2',
            [w, request.requestId],
          )
        ).rows[0];
        if (previous) {
          if (!isDeepStrictEqual(previous.payload, request))
            throw new Error('CONFLICT');
          return (await readSeries(c, w, previous.series_id))[0]!;
        }
        const { input, expanded, preview } = await prepare(
          c,
          w,
          request.input,
          now,
        );
        if (!isDeepStrictEqual(preview, request.expectedPreview))
          throw new Error('PREVIEW_CHANGED');
        if (!expanded.occurrences.length) throw new Error('INVALID_INPUT');
        const row = (
          await c.query(
            'INSERT INTO kompass.recurrence_series(workspace_id,kind,template,frequency,cadence_interval,start_date,until_date) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',
            [
              w,
              input.kind,
              JSON.stringify(input.template),
              input.rule.frequency,
              input.rule.interval,
              recurrenceAnchor(input),
              input.rule.until,
            ],
          )
        ).rows[0];
        await materialize(c, w, row.id, 1, expanded, now);
        await c.query(
          'INSERT INTO kompass.recurrence_requests(workspace_id,request_id,series_id,payload) VALUES($1,$2,$3,$4)',
          [w, request.requestId, row.id, JSON.stringify(request)],
        );
        return (await readSeries(c, w, row.id))[0]!;
      });
    },
  };
}
