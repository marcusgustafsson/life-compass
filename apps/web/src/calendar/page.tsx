import { HandoffBoard } from './handoffs';
import { rides } from './handoff-messages';
import { weekDate } from '@kompass/contracts/weekly';
import { ChoreAction } from './chore';
import { rm } from '../recurrence/messages';
import { taskSchema, taskUpdate } from '@kompass/contracts/everyday';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeading } from '../page-help';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Field, Select } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  calendarContext,
  calendarLocation,
  calendarView,
  eventSchema,
  type CalendarEvent,
  type CalendarMode,
  type CalendarView,
} from '@kompass/contracts/calendar';
import { api, ApiError } from '../account/api';
import { accessChanged } from '../account/privacy';
import { Revalidation, accessDenied } from '../account/revalidation';
import { Loading } from '../account/shared';
import {
  WorkspaceFrame,
  ReadError,
  styles,
  useEditor,
} from '../planning/shared';
import { workspaceDateFormat } from './week';
import { Week } from './week-view';
import css from './week.module.css';
import { EventForm } from './forms';
import { CalendarViews, EventEntry } from './views';
import {
  calendarPath,
  calendarRange,
  firstDate,
  lastDate,
  shiftDate,
} from './dates';
import { cm } from './messages';
import calendarStyles from './styles.module.css';
export function CalendarPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => <CalendarStart key={id} id={id} session={session} />}
    </WorkspaceFrame>
  );
}
function CalendarStart({ id, session }: { id: string; session: Session }) {
  const location = useLocation();
  const context = useQuery({
    queryKey: ['calendar-context', session.user!.id, id],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + id + '/calendar/context',
        calendarContext,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const { data: clock, refetch: refreshClock } = context;
  useEffect(() => {
    if (!clock) return;
    const format = workspaceDateFormat(clock.timeZone);
    const check = () => {
      if (
        document.visibilityState === 'visible' &&
        (!format || format.format(new Date()) !== clock.asOf)
      )
        void refreshClock();
    };
    const timer = window.setInterval(check, format ? 30000 : 300000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [clock, refreshClock]);
  if (context.error && !context.data)
    return (
      <ReadError error={context.error} retry={() => void context.refetch()} />
    );
  if (!context.data) return <Loading />;
  const params = new URLSearchParams(location.search),
    entries = [...params.entries()];
  const selected = entries.length
    ? calendarLocation.safeParse(Object.fromEntries(params))
    : calendarLocation.safeParse({ date: context.data.asOf, view: 'week' });
  return (
    <Revalidation
      pending={context.isFetching}
      error={context.error}
      fallback={
        context.error ? (
          <ReadError
            error={context.error}
            retry={() => void context.refetch()}
          />
        ) : undefined
      }
    >
      {!selected.success ||
      new Set(entries.map(([key]) => key)).size !== entries.length ? (
        <>
          <p role="alert">{cm.invalidRoute}</p>
          <Link to={'/workspaces/' + id + '/calendar'}>{cm.reset}</Link>
        </>
      ) : (
        <Calendar
          id={id}
          session={session}
          date={selected.data.date}
          mode={selected.data.view}
          today={context.data.asOf}
        />
      )}
    </Revalidation>
  );
}
function Calendar({
  id,
  session,
  date,
  mode,
  today,
}: {
  id: string;
  session: Session;
  date: string;
  mode: CalendarMode;
  today: string;
}) {
  const navigate = useNavigate(),
    range = calendarRange(date, mode),
    root = '/api/workspaces/' + id + '/calendar';
  const editor = useEditor<CalendarEvent | null>(),
    [showArchived, setShowArchived] = useState(false);
  const client = useQueryClient();
  const operation = useRef(new AbortController());
  const trigger = useRef<HTMLElement | null>(null);
  const create = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  useEffect(() => {
    operation.current = new AbortController();
    return () => operation.current.abort();
  }, []);
  const openEditor = (value: CalendarEvent | null | undefined) => {
    operation.current.abort();
    operation.current = new AbortController();
    if (value !== undefined)
      trigger.current = document.activeElement as HTMLElement | null;
    restore.current = value === undefined;
    editor.open(value);
  };
  const query = useQuery({
    queryKey: ['calendar', session.user!.id, id, range.from, range.to],
    queryFn: ({ signal }) =>
      api(
        root + '/view?' + new URLSearchParams(range),
        calendarView,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    placeholderData: (previous) => previous,
  });
  useEffect(() => {
    if (
      !restore.current ||
      query.isFetching ||
      query.error ||
      editor.value !== undefined
    )
      return;
    const frame = requestAnimationFrame(() => {
      if (!restore.current) return;
      restore.current = false;
      if (document.activeElement !== document.body) return;
      const previous = trigger.current;
      if (previous?.isConnected && previous.getClientRects().length)
        previous.focus();
      else create.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [editor.value, query.isFetching, query.error, date, mode]);
  const [retained, setRetained] = useState<CalendarView>();
  useEffect(() => {
    if (query.data) setRetained(query.data);
  }, [query.data]);
  const denied = useRef(false);
  useEffect(() => {
    if (accessDenied(query.error) && !denied.current) {
      denied.current = true;
      window.dispatchEvent(new Event(accessChanged));
    } else if (!query.error) denied.current = false;
  }, [query.error]);
  const data = query.data ?? retained;
  const refresh = async (signal: AbortSignal) => {
    const result = await query.refetch();
    if (signal.aborted) return;
    if (result.error) {
      if (accessDenied(result.error))
        window.dispatchEvent(new Event(accessChanged));
      throw result.error;
    }
    return result.data!;
  };
  const failure =
    query.error instanceof ApiError &&
    query.error.code === 'RANGE_TOO_LARGE' ? (
      <p role="alert">{cm.rangeTooLarge}</p>
    ) : query.error ? (
      <ReadError error={query.error} retry={() => void query.refetch()} />
    ) : undefined;
  const canCreate =
    data && !query.error && !query.isFetching && editor.value === undefined;
  return (
    <>
      <div className={css.top}>
        <PageHeading firstStep={canCreate ? create : undefined}>
          {cm.title}
        </PageHeading>
        {canCreate && (
          <div className={styles.actions}>
            <Link
              to={'/workspaces/' + id + '/recurrence'}
              state={{ chore: date < today ? today : date }}
            >
              {rm.chore}
            </Link>
            <Button ref={create} onClick={() => openEditor(null)}>
              {cm.newEvent}
            </Button>
          </div>
        )}
      </div>
      {mode !== 'week' && <p className={styles.lead}>{cm.intro}</p>}
      <div className={css.toolbar}>
        <nav className={css.arrows} aria-label={cm.title}>
          <Link
            to={calendarPath(id, shiftDate(date, mode, -1), mode)}
            aria-label={cm.previous[mode]}
            title={cm.previous[mode]}
          >
            <span aria-hidden="true">‹</span>
          </Link>
          <Link to={calendarPath(id, today, mode)}>{cm.today}</Link>
          <Link
            to={calendarPath(id, shiftDate(date, mode, 1), mode)}
            aria-label={cm.next[mode]}
            title={cm.next[mode]}
          >
            <span aria-hidden="true">›</span>
          </Link>
        </nav>
        <div className={css.controls}>
          <Field
            label={cm.date}
            type="date"
            min={firstDate}
            max={lastDate}
            value={date}
            onChange={(e) => {
              const parsed = calendarLocation.safeParse({
                date: e.target.value,
                view: mode,
              });
              if (parsed.success)
                void navigate(calendarPath(id, parsed.data.date, mode));
            }}
          />
          <div className={css.native}>
            <Select
              label={cm.view}
              value={mode}
              onChange={(e) =>
                void navigate(
                  calendarPath(id, date, e.target.value as CalendarMode),
                )
              }
            >
              {Object.entries(cm.views).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          <div className={css.modes}>
            {(['day', 'week', 'month'] as const).map((view) => (
              <Link
                key={view}
                aria-current={mode === view ? 'page' : undefined}
                to={calendarPath(id, date, view)}
              >
                {cm.views[view]}
              </Link>
            ))}
          </div>
        </div>
      </div>
      {!data ? (
        (failure ?? <Loading />)
      ) : (
        <Revalidation
          pending={query.isFetching}
          error={query.error}
          fallback={failure}
        >
          {id.toLowerCase() !== session.user!.personalWorkspaceId &&
            weekDate.safeParse(calendarRange(date, 'week').from).success &&
            (mode === 'week' ? (
              <HandoffBoard
                key={id + range.from}
                week={range.from}
                id={id}
                session={session}
                zone={data.timeZone}
                slots={data.handoffs ?? []}
                members={data.assignees}
              />
            ) : (
              <Link to={calendarPath(id, date, 'week')}>
                {rides.title} · {rides.calendar}
              </Link>
            ))}
          {mode !== 'week' && (
            <p className={styles.meta}>
              {cm.displayZone}: {data.timeZone} · {range.from} –{' '}
              {data.days.at(-1)?.date}
            </p>
          )}
          {editor.value !== undefined ? (
            <EventForm
              key={(editor.value?.id ?? 'new') + '-' + editor.value?.version}
              event={editor.value}
              data={data}
              date={date}
              cancel={() => openEditor(undefined)}
              reload={async () => {
                if (!editor.value) return;
                const request = operation.current;
                try {
                  const fresh = await api(
                    root + '/events/' + editor.value.id,
                    eventSchema,
                    undefined,
                    request.signal,
                  );
                  if (request.signal.aborted) return;
                  editor.replace(fresh);
                  await refresh(request.signal);
                } catch (error) {
                  if (!request.signal.aborted && accessDenied(error))
                    window.dispatchEvent(new Event(accessChanged));
                  throw error;
                }
              }}
              save={async (input, archived) => {
                const old = editor.value,
                  request = operation.current;
                const saved = await api(
                  root + '/events' + (old ? '/' + old.id + '/edit' : ''),
                  eventSchema,
                  {
                    method: 'POST',
                    csrf: session.csrfToken,
                    body: old
                      ? { ...input, archived, expectedVersion: old.version }
                      : input,
                  },
                  request.signal,
                );
                if (request.signal.aborted) return;
                restore.current = true;
                editor.finish();
                await refresh(request.signal);
                if (request.signal.aborted) return;
                const savedDate =
                  saved.kind === 'all_day'
                    ? saved.startDate
                    : saved.display.localStart.slice(0, 10);
                if (
                  !saved.archived &&
                  (savedDate < range.from || savedDate >= range.to)
                )
                  void navigate(calendarPath(id, savedDate, mode));
              }}
            />
          ) : null}
          <ChoreAction.Provider
            value={async (task) => {
              const signal = operation.current.signal;
              try {
                await api(
                  '/api/workspaces/' + id + '/tasks/' + task.id + '/edit',
                  taskSchema,
                  {
                    method: 'POST',
                    csrf: session.csrfToken,
                    body: taskUpdate.parse({
                      ...task,
                      expectedVersion: task.version,
                      status:
                        task.status === 'completed' ? 'planned' : 'completed',
                    }),
                  },
                  signal,
                );
              } finally {
                if (!signal.aborted)
                  await Promise.all(
                    ['calendar', 'everyday', 'weekly'].map((key) =>
                      client.invalidateQueries({
                        queryKey: [key, session.user!.id, id],
                      }),
                    ),
                  );
              }
            }}
          >
            {mode === 'week' ? (
              <Week
                data={data}
                id={id}
                actor={session.user!.id}
                date={date}
                today={today}
                edit={openEditor}
              />
            ) : (
              <CalendarViews
                data={data}
                id={id}
                mode={mode}
                edit={openEditor}
              />
            )}
          </ChoreAction.Provider>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            {cm.showArchived}
          </label>
          {showArchived && (
            <section aria-label={cm.archivedTitle}>
              <h2>{cm.archivedTitle}</h2>
              <ul className={calendarStyles.entries}>
                {data.events
                  .filter((event) => event.archived)
                  .map((event) => (
                    <EventEntry
                      key={event.id}
                      event={event}
                      zone={data.timeZone}
                      edit={openEditor}
                    />
                  ))}
              </ul>
              {!data.events.some((event) => event.archived) && (
                <p>{cm.emptyArchived}</p>
              )}
            </section>
          )}
        </Revalidation>
      )}
    </>
  );
}
