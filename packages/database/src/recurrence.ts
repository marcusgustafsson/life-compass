import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type pg from 'pg';
import {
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
  const preview = recurrencePreview.parse({
    ...settings,
    kind: input.kind,
    occurrences: expanded.occurrences.map((row) => ({
      date: row.date,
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
