import { PageHeading } from '../page-help';
import { useEffect, useRef, useState } from 'react';
import { calendarDate } from '@kompass/contracts/calendar';
import { useLocation, Link, useSearchParams, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Button } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  seriesSchema,
  recurrenceList,
  type Series,
  recurrenceAnchor,
} from '@kompass/contracts/recurrence';
import { everydayView } from '@kompass/contracts/everyday';
import { api } from '../account/api';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { Loading } from '../account/shared';
import { WorkspaceFrame, ReadError, styles } from '../planning/shared';
import { calendarPath } from '../calendar/dates';
import { SeriesForm } from './forms';
import { rm } from './messages';
export function RecurrencePage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => <SeriesPage key={id} id={id} session={session} />}
    </WorkspaceFrame>
  );
}
function SeriesPage({ id, session }: { id: string; session: Session }) {
  const scope = useRef(new AbortController()),
    navigate = useNavigate();
  const [notice, setNotice] = useState('');
  useEffect(() => {
    scope.current = new AbortController();
    return () => scope.current.abort();
  }, []);

  const [search] = useSearchParams(),
    filter = z
      .strictObject({ series: z.uuid().optional() })
      .safeParse(Object.fromEntries(search));
  const query = useQuery({
    queryKey: ['recurrence', session.user!.id, id],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + id + '/recurrence',
        recurrenceList,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const choices = useQuery({
    queryKey: ['recurrence-choices', session.user!.id, id],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + id + '/everyday/view',
        everydayView,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const location = useLocation();
  const chore = calendarDate.safeParse(location.state?.chore).data;
  const [editor, setEditor] = useState<
      | {
          series: Series | null;
          stop: boolean;
          key: number;
        }
      | undefined
    >(chore ? { series: null, stop: false, key: 0 } : undefined),
    counter = useRef(0),
    trigger = useRef<HTMLElement | null>(null),
    newButton = useRef<HTMLButtonElement>(null);
  const open = (series: Series | null, stop = false) => {
    trigger.current = document.activeElement as HTMLElement;
    setEditor({ series, stop, key: ++counter.current });
  };
  const close = () => {
    setEditor(undefined);
    if (chore) void navigate(location.pathname, { replace: true, state: null });
    requestAnimationFrame(() => {
      if (trigger.current?.isConnected) trigger.current.focus();
      else newButton.current?.focus();
    });
  };
  const refresh = async () => {
    const results = await Promise.all([query.refetch(), choices.refetch()]);
    for (const result of results)
      if (result.error) {
        if (accessDenied(result.error))
          window.dispatchEvent(new Event(accessChanged));
        throw result.error;
      }
    return results[0]!.data!;
  };
  const error = query.error ?? choices.error;
  const fallback = error ? (
    <ReadError error={error} retry={() => void refresh().catch(() => {})} />
  ) : undefined;
  if (!query.data || !choices.data) return fallback ?? <Loading />;
  const data = query.data,
    selected = filter.success ? filter.data.series : undefined;
  if (
    !filter.success ||
    [...search.keys()].length !== new Set(search.keys()).size ||
    (selected && !data.series.some((s) => s.id === selected))
  )
    return (
      <>
        <p role="alert">{rm.invalidFilter}</p>
        <Link to={'/workspaces/' + id + '/recurrence'}>{rm.all}</Link>
      </>
    );
  return (
    <>
      <PageHeading>{rm.title}</PageHeading>
      <p className={styles.lead}>{rm.intro}</p>
      <Revalidation
        pending={query.isFetching || choices.isFetching}
        error={error}
        fallback={fallback}
      >
        <p>{rm.limit}</p>
        {notice && <p role="status">{notice}</p>}
        {editor ? (
          <SeriesForm
            key={editor.key}
            chore={editor.key === 0 ? chore : undefined}
            series={editor.series}
            stop={editor.stop}
            data={choices.data}
            asOf={data.asOf}
            timeZone={data.timeZone}
            id={id}
            session={session}
            cancel={close}
            submit={async (series, body) => {
              const signal = scope.current.signal;
              try {
                return await api(
                  '/api/workspaces/' +
                    id +
                    '/recurrence' +
                    (series ? '/' + series.id + '/change' : ''),
                  seriesSchema,
                  { method: 'POST', csrf: session.csrfToken, body },
                  signal,
                );
              } finally {
                // The workspace owns confirmed mutations. Closing an editor
                // stops its continuation, but still reconciles a committed save.
                if (!signal.aborted) await refresh();
              }
            }}
            saved={async (result, signal) => {
              if (signal.aborted) return;
              close();
              setNotice(rm.saved(result.template.title));
              if (selected && selected !== result.id)
                void navigate('/workspaces/' + id + '/recurrence');
            }}
            reload={async (signal) => {
              const fresh = await refresh();
              if (signal.aborted) return;
              const series = fresh.series.find(
                (s) => s.id === editor.series?.id,
              );
              if (series)
                setEditor({
                  series,
                  stop: editor.stop,
                  key: ++counter.current,
                });
            }}
          />
        ) : (
          <Button ref={newButton} onClick={() => open(null)}>
            {rm.new}
          </Button>
        )}
        {selected && (
          <Link to={'/workspaces/' + id + '/recurrence'}>{rm.all}</Link>
        )}
        {!data.series.length && <p>{rm.empty}</p>}
        {data.series
          .filter((s) => !selected || s.id === selected)
          .map((series) => (
            <article
              key={series.id}
              aria-label={series.template.title}
              className={styles.card}
            >
              <h2>{series.template.title}</h2>
              <p>
                {series.kind === 'task' ? rm.task : rm.event} ·{' '}
                {rm.rhythm(series.rule.frequency, series.rule.interval)}
              </p>
              <p>
                {recurrenceAnchor(series)} – {series.rule.until}
              </p>
              {series.kind === 'task' && (
                <p>
                  {rm.owner} ·{' '}
                  {choices.data?.assignees.find(
                    (a) => a.id === series.template.assigneeId,
                  )?.name ??
                    (series.template.assigneeId
                      ? rm.unavailable
                      : rm.unassigned)}
                </p>
              )}
              {series.stoppedFrom && <p>{rm.stopped(series.stoppedFrom)}</p>}
              <div className={styles.actions}>
                {series.kind === 'task' && (
                  <Link to={calendarPath(id, recurrenceAnchor(series), 'day')}>
                    {rm.calendar}
                  </Link>
                )}
                <Button onClick={() => open(series)}>{rm.change}</Button>
                <Button onClick={() => open(series, true)}>{rm.stop}</Button>
                <Link
                  to={
                    series.kind === 'task'
                      ? '/workspaces/' + id + '/tasks'
                      : calendarPath(id, recurrenceAnchor(series), 'day')
                  }
                >
                  {rm.show}
                </Link>
              </div>
            </article>
          ))}
      </Revalidation>
    </>
  );
}
