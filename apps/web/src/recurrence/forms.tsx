import { useEffect, useRef, useState } from 'react';
import { Button, Field, Select, Textarea } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import type { EverydayView } from '@kompass/contracts/everyday';
import {
  recurrencePreview,
  recurrenceChangePreview,
  seriesSchema,
  recurrenceAnchor,
  type RecurrenceInput,
  type RecurrencePreview,
  type RecurrenceChangePreview,
  type Series,
} from '@kompass/contracts/recurrence';
import { api, ApiError } from '../account/api';
import { styles } from '../planning/shared';
import { cm } from '../calendar/messages';
import { em } from '../everyday/messages';
import { addDays, lastDate } from '../calendar/dates';
import { rm } from './messages';
import css from './styles.module.css';
const text = (d: FormData, n: string) => String(d.get(n) ?? '');
function Choice({
  name,
  label,
  options,
  initial,
}: {
  name: string;
  label: string;
  options: { id: string; name: string }[];
  initial?: string | null | undefined;
}) {
  const [selected, setSelected] = useState(initial ?? '');
  const missing = !!selected && !options.some((o) => o.id === selected);
  return (
    <Select
      name={name}
      label={label}
      value={selected}
      onChange={(e) => setSelected(e.target.value)}
      aria-invalid={missing || undefined}
      {...(missing ? { hint: rm.unavailable } : {})}
      ref={(element) =>
        element?.setCustomValidity(missing ? rm.unavailable : '')
      }
    >
      <option value="">
        {name === 'assigneeId' ? em.noAssignee : rm.noLink}
      </option>
      {missing && <option value={selected}>{rm.unavailable}</option>}
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </Select>
  );
}
export function SeriesForm({
  series,
  stop,
  data,
  asOf,
  timeZone,
  id,
  session,
  cancel,
  saved,
  reload,
}: {
  series: Series | null;
  stop: boolean;
  data: EverydayView;
  asOf: string;
  timeZone: string;
  id: string;
  session: Session;
  cancel: () => void;
  saved: (signal: AbortSignal) => Promise<void>;
  reload: (signal: AbortSignal) => Promise<void>;
}) {
  const minimum = series ? addDays(asOf, 1) : asOf,
    anchor = series ? recurrenceAnchor(series) : minimum,
    first = anchor < minimum ? minimum : anchor;
  const [kind, setKind] = useState<'task' | 'event'>(series?.kind ?? 'task'),
    [timing, setTiming] = useState<'all_day' | 'timed'>(
      series?.kind === 'event' ? series.template.kind : 'all_day',
    );
  const [from, setFrom] = useState(minimum),
    [start, setStart] = useState(first),
    [participants, setParticipants] = useState(
      series?.kind === 'event' ? series.template.participantIds : [],
    );
  const [preview, setPreview] = useState<{
    shown: RecurrencePreview | RecurrenceChangePreview;
    input: RecurrenceInput | null;
    from: string;
    requestId: string;
  }>();
  const [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  const operation = useRef(new AbortController()),
    form = useRef<HTMLFormElement>(null),
    previewHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    operation.current = new AbortController();
    form.current?.querySelector<HTMLInputElement>('input')?.focus();
    return () => operation.current.abort();
  }, []);
  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);
  const task = series?.kind === 'task' ? series.template : undefined,
    event = series?.kind === 'event' ? series.template : undefined;
  const root = '/api/workspaces/' + id + '/recurrence';
  const act = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (pending) return;
    const signal = operation.current.signal;
    setPending(true);
    setError(undefined);
    try {
      await action(signal);
    } catch (e) {
      if (!signal.aborted) setError(e);
    } finally {
      if (!signal.aborted) setPending(false);
    }
  };
  const errorText =
    error instanceof ApiError
      ? error.code === 'AMBIGUOUS_LOCAL_TIME'
        ? rm.ambiguous
        : error.code === 'INVALID_INPUT' || error.code === 'INVALID_LOCAL_TIME'
          ? rm.invalid
          : error.code === 'PREVIEW_CHANGED'
            ? rm.changed
            : error.code === 'RANGE_TOO_LARGE'
              ? rm.tooLarge
              : error.status === 409
                ? rm.conflict
                : rm.failed
      : rm.failed;
  return (
    <section className={styles.card}>
      <h2>{series ? (stop ? rm.stop : rm.change) : rm.new}</h2>
      {series && <p>{stop ? rm.stopHint : rm.history}</p>}
      <form
        ref={form}
        className={styles.form}
        onChange={() => {
          setPreview(undefined);
          setError(undefined);
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          void act(async (signal) => {
            const common = {
              title: text(d, 'title'),
              description: text(d, 'description'),
            };
            const input: RecurrenceInput | null = stop
              ? null
              : kind === 'task'
                ? {
                    kind,
                    rule: {
                      frequency: text(d, 'frequency') as
                        'daily' | 'weekly' | 'monthly',
                      interval: Number(text(d, 'interval')),
                      until: text(d, 'until'),
                    },
                    template: {
                      ...common,
                      plannedDate: text(d, 'start'),
                      dueDate: text(d, 'dueDate') || null,
                      priority: text(d, 'priority') as
                        'low' | 'normal' | 'high',
                      areaId: text(d, 'areaId') || null,
                      goalId: text(d, 'goalId') || null,
                      projectId: text(d, 'projectId') || null,
                      milestoneId: text(d, 'milestoneId') || null,
                      assigneeId: text(d, 'assigneeId') || null,
                      checklist: text(d, 'checklist')
                        .split(/\r?\n/)
                        .map((s) => s.trim())
                        .filter(Boolean),
                    },
                  }
                : {
                    kind,
                    rule: {
                      frequency: text(d, 'frequency') as
                        'daily' | 'weekly' | 'monthly',
                      interval: Number(text(d, 'interval')),
                      until: text(d, 'until'),
                    },
                    template: {
                      ...common,
                      location: text(d, 'location'),
                      category: text(d, 'category') as
                        'activity' | 'recovery' | 'review' | 'other',
                      participantIds: participants,
                      ...(timing === 'all_day'
                        ? {
                            kind: timing,
                            startDate: text(d, 'start'),
                            endDate: addDays(text(d, 'lastDay'), 1),
                          }
                        : {
                            kind: timing,
                            localStart: text(d, 'localStart'),
                            timeZone: text(d, 'timeZone'),
                            durationMinutes: Number(text(d, 'durationMinutes')),
                            disambiguation: text(d, 'disambiguation') as
                              'reject' | 'earlier' | 'later',
                          }),
                    },
                  };
            const shown = series
              ? await api(
                  root + '/' + series.id + '/preview-change',
                  recurrenceChangePreview,
                  {
                    method: 'POST',
                    csrf: session.csrfToken,
                    body: { expectedVersion: series.version, from, input },
                  },
                  signal,
                )
              : await api(
                  root + '/preview',
                  recurrencePreview,
                  { method: 'POST', csrf: session.csrfToken, body: input! },
                  signal,
                );
            if (!signal.aborted)
              setPreview({
                shown,
                input,
                from,
                requestId: crypto.randomUUID(),
              });
          });
        }}
      >
        <fieldset disabled={pending} className={styles.formFields}>
          {series && (
            <Field
              label={rm.from}
              type="date"
              required
              min={minimum}
              max={lastDate}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          )}
          {!stop && (
            <>
              <Select
                label={rm.content}
                value={kind}
                disabled={!!series}
                onChange={(e) => setKind(e.target.value as 'task' | 'event')}
              >
                <option value="task">{rm.task}</option>
                <option value="event">{rm.event}</option>
              </Select>
              <Field
                label={rm.name}
                name="title"
                required
                maxLength={80}
                defaultValue={series?.template.title ?? ''}
              />
              <Textarea
                label={em.description}
                name="description"
                maxLength={4000}
                defaultValue={series?.template.description ?? ''}
              />
              {kind === 'event' && (
                <Select
                  label={cm.kind}
                  value={timing}
                  onChange={(e) =>
                    setTiming(e.target.value as 'all_day' | 'timed')
                  }
                >
                  <option value="all_day">{cm.allDay}</option>
                  <option value="timed">{cm.timed}</option>
                </Select>
              )}
              {kind === 'task' || timing === 'all_day' ? (
                <Field
                  label={rm.first}
                  name="start"
                  type="date"
                  required
                  min={series ? from : minimum}
                  max={lastDate}
                  value={start}
                  onChange={(e) => setStart(e.target.value)}
                />
              ) : (
                <Field
                  label={cm.start}
                  name="localStart"
                  type="datetime-local"
                  required
                  min={(series ? from : minimum) + 'T00:00'}
                  max={lastDate + 'T23:59'}
                  defaultValue={
                    first +
                    'T' +
                    (event?.kind === 'timed'
                      ? event.localStart.slice(11)
                      : '09:00')
                  }
                />
              )}
              {kind === 'task' ? (
                <>
                  <Field
                    label={em.dueDate}
                    type="date"
                    name="dueDate"
                    min="1900-01-01"
                    max={lastDate}
                    defaultValue={task?.dueDate ?? ''}
                  />
                  <Select
                    label={em.priority}
                    name="priority"
                    defaultValue={task?.priority ?? 'normal'}
                  >
                    {Object.entries(em.priorities).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </Select>
                  <Textarea
                    label={rm.checklist}
                    name="checklist"
                    hint={rm.checklistHint}
                    maxLength={6030}
                    defaultValue={task?.checklist.join('\n') ?? ''}
                  />
                  <Choice
                    name="assigneeId"
                    label={em.assignee}
                    options={data.assignees}
                    initial={task?.assigneeId}
                  />
                  <Choice
                    name="areaId"
                    label={em.area}
                    options={data.areas
                      .filter((x) => x.kind === 'area' && !x.archived)
                      .map((x) => ({ id: x.id, name: x.title }))}
                    initial={task?.areaId}
                  />
                  <Choice
                    name="goalId"
                    label={em.goal}
                    options={data.goals
                      .filter((x) => !x.archived)
                      .map((x) => ({ id: x.id, name: x.title }))}
                    initial={task?.goalId}
                  />
                  <Choice
                    name="projectId"
                    label={em.project}
                    options={data.projects
                      .filter((x) => !x.archived)
                      .map((x) => ({ id: x.id, name: x.title }))}
                    initial={task?.projectId}
                  />
                  <Choice
                    name="milestoneId"
                    label={em.milestone}
                    options={data.milestones
                      .filter((x) => !x.archived)
                      .map((x) => ({ id: x.id, name: x.title }))}
                    initial={task?.milestoneId}
                  />
                </>
              ) : (
                <>
                  {timing === 'all_day' ? (
                    <Field
                      label={cm.lastDay}
                      name="lastDay"
                      type="date"
                      required
                      min={start}
                      max={lastDate}
                      defaultValue={
                        event?.kind === 'all_day' && event.endDate > first
                          ? addDays(event.endDate, -1)
                          : first
                      }
                    />
                  ) : (
                    <>
                      <Field
                        label={cm.zone}
                        name="timeZone"
                        required
                        maxLength={80}
                        defaultValue={
                          event?.kind === 'timed' ? event.timeZone : timeZone
                        }
                      />
                      <Field
                        label={cm.duration}
                        name="durationMinutes"
                        type="number"
                        required
                        min={1}
                        max={1440}
                        step={1}
                        defaultValue={
                          event?.kind === 'timed' ? event.durationMinutes : 60
                        }
                      />
                      <Select
                        label={rm.overlap}
                        name="disambiguation"
                        defaultValue={
                          event?.kind === 'timed'
                            ? event.disambiguation
                            : 'reject'
                        }
                      >
                        <option value="reject">{cm.reject}</option>
                        <option value="earlier">{cm.earlier}</option>
                        <option value="later">{cm.later}</option>
                      </Select>
                    </>
                  )}
                  <Field
                    label={cm.location}
                    name="location"
                    maxLength={200}
                    defaultValue={event?.location ?? ''}
                  />
                  <Select
                    label={cm.category}
                    name="category"
                    defaultValue={event?.category ?? 'activity'}
                  >
                    {Object.entries(cm.categories).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </Select>
                  <fieldset className={styles.fieldset}>
                    <legend>{cm.participants}</legend>
                    <p>{cm.visibility}</p>
                    {[
                      ...data.assignees,
                      ...participants
                        .filter((p) => !data.assignees.some((a) => a.id === p))
                        .map((p) => ({ id: p, name: rm.unavailable })),
                    ].map((person) => {
                      const missing = !data.assignees.some(
                        (a) => a.id === person.id,
                      );
                      return (
                        <label key={person.id} className={styles.check}>
                          <input
                            type="checkbox"
                            checked={participants.includes(person.id)}
                            aria-invalid={missing || undefined}
                            ref={(element) =>
                              element?.setCustomValidity(
                                missing ? rm.unavailable : '',
                              )
                            }
                            onChange={(e) =>
                              setParticipants((old) =>
                                e.target.checked
                                  ? [...old, person.id]
                                  : old.filter((p) => p !== person.id),
                              )
                            }
                          />
                          {person.name}
                        </label>
                      );
                    })}
                  </fieldset>
                </>
              )}
              <Select
                label={rm.frequency}
                name="frequency"
                defaultValue={series?.rule.frequency ?? 'daily'}
              >
                {Object.entries(rm.frequencies).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </Select>
              <Field
                label={rm.interval}
                name="interval"
                type="number"
                required
                min={1}
                max={12}
                step={1}
                defaultValue={series?.rule.interval ?? 1}
              />
              <Field
                label={rm.until}
                name="until"
                type="date"
                required
                min={start}
                max={lastDate}
                defaultValue={
                  series && series.rule.until >= first
                    ? series.rule.until
                    : first
                }
              />
            </>
          )}
        </fieldset>
        <div className={styles.actions}>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {rm.preview}
          </Button>
          <Button type="button" onClick={cancel}>
            {rm.cancel}
          </Button>
        </div>
        {pending && <p role="status">{rm.busy}</p>}
        {error !== undefined && (
          <div role="alert">
            <p>{errorText}</p>
            {series &&
              error instanceof ApiError &&
              error.code === 'CONFLICT' && (
                <Button type="button" onClick={() => void act(reload)}>
                  {rm.reload}
                </Button>
              )}
          </div>
        )}
        {preview && (
          <section className={css.preview} aria-label={rm.previewTitle}>
            <h3 ref={previewHeading} tabIndex={-1}>
              {rm.previewTitle}
            </h3>
            <p>{rm.generated(preview.shown.occurrences.length)}</p>
            <ul className={css.dates}>
              {preview.shown.occurrences.map((row) => (
                <li key={row.date}>
                  {row.date}
                  {row.time?.kind === 'timed'
                    ? ' · ' +
                      row.time.localStart.slice(11) +
                      ' · ' +
                      row.time.timeZone +
                      ' · ' +
                      row.time.startAt
                    : ''}
                </li>
              ))}
            </ul>
            {!!preview.shown.skipped.length && (
              <>
                <h4>{rm.skipped}</h4>
                <ul className={css.dates}>
                  {preview.shown.skipped.map((row) => (
                    <li key={row.candidate}>
                      {row.candidate + ' · ' + rm.reasons[row.reason]}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {'cancel' in preview.shown && (
              <>
                <p>{rm.cancelled(preview.shown.cancel.length)}</p>
                <ul className={css.dates}>
                  {preview.shown.cancel.map((row) => (
                    <li key={row.id}>{row.date}</li>
                  ))}
                </ul>
                <p>{rm.preserved(preview.shown.preserved.length)}</p>
                <ul className={css.dates}>
                  {preview.shown.preserved.map((row) => (
                    <li key={row.id}>
                      {row.date + ' · ' + rm.preservedReasons[row.reason]}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!stop && !preview.shown.occurrences.length && (
              <p role="status">{rm.emptyPreview}</p>
            )}
            <Button
              type="button"
              disabled={pending || (!stop && !preview.shown.occurrences.length)}
              onClick={() =>
                void act(async (signal) => {
                  await api(
                    series ? root + '/' + series.id + '/change' : root,
                    seriesSchema,
                    {
                      method: 'POST',
                      csrf: session.csrfToken,
                      body: {
                        requestId: preview.requestId,
                        input: preview.input,
                        expectedPreview: preview.shown,
                        ...(series
                          ? {
                              expectedVersion: series.version,
                              from: preview.from,
                            }
                          : {}),
                      },
                    },
                    signal,
                  );
                  if (!signal.aborted) await saved(signal);
                })
              }
            >
              {series ? (stop ? rm.stopApply : rm.apply) : rm.create}
            </Button>
          </section>
        )}
      </form>
    </section>
  );
}
