import { useState, useEffect, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import type { Goal } from '@kompass/contracts/annual';
import { goalHistory } from '@kompass/contracts/goal-history';
import { Button } from '@kompass/design-system';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { ReadError, styles } from './shared';
import { a, mi } from './annual-messages';
import { gm } from './goal-messages';
export function GoalMetrics({ goal: g }: { goal: Goal }) {
  const amount = (v: string | null) => v?.replace('.', ',') ?? '';
  return (
    <>
      {(g.type === 'numeric' || g.type === 'financial') && (
        <p>
          {a.baseline}: {amount(g.baseline)}{' '}
          {g.type === 'financial' ? g.currency : g.unit}
        </p>
      )}
      {g.type === 'numeric' || g.type === 'financial' ? (
        <p>
          {amount(g.current)} / {amount(g.target)}{' '}
          {g.type === 'financial' ? g.currency : g.unit} · {g.progress.percent}{' '}
          %
        </p>
      ) : g.type === 'frequency' ? (
        <p>
          {g.currentCount} / {g.targetCount} · {g.progress.percent} %<br />
          {g.periodStart} – {g.periodEnd}
        </p>
      ) : (
        <p>
          {g.type === 'qualitative'
            ? a.noMetric
            : a.milestoneMetric +
              ' ' +
              mi.progress(
                g.progress.completed ?? 0,
                g.progress.eligible ?? 0,
                g.progress.paused ?? 0,
                g.progress.percent,
              )}
        </p>
      )}
      {g.startDate && (
        <p>
          {gm.startDate}: {g.startDate}
        </p>
      )}
      {g.targetDate && (
        <p>
          {gm.targetDate}: {g.targetDate}
        </p>
      )}
      {g.assigneeId && (
        <p>
          {gm.assignee}: {g.assigneeName}
        </p>
      )}
    </>
  );
}
export function GoalHistory({
  id,
  session,
  goalId,
}: {
  id: string;
  session: Session;
  goalId: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? gm.hideHistory : gm.showHistory}
      </Button>
      {open && <History id={id} session={session} goalId={goalId} />}
    </>
  );
}
function History({
  id,
  session,
  goalId,
}: {
  id: string;
  session: Session;
  goalId: string;
}) {
  const query = useInfiniteQuery({
    queryKey: ['goal-history', session.user!.id, id, goalId],
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      api(
        '/api/workspaces/' +
          id +
          '/goals/' +
          goalId +
          '/history' +
          (pageParam ? '?before=' + pageParam : ''),
        goalHistory,
        undefined,
        signal,
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const denied = useRef(false);
  useEffect(() => {
    if (accessDenied(query.error) && !denied.current) {
      denied.current = true;
      window.dispatchEvent(new Event(accessChanged));
    }
  }, [query.error]);
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={
        query.error ? (
          <ReadError error={query.error} retry={() => void query.refetch()} />
        ) : undefined
      }
    >
      <section aria-label={gm.history} className={styles.page}>
        <h4>{gm.history}</h4>
        {!query.data.pages[0]!.events.length && <p>{gm.empty}</p>}
        {query.data.pages
          .flatMap((p) => p.events)
          .map((e) => (
            <div key={e.id} className={styles.row}>
              <p>
                <strong>{gm.kinds[e.kind]}</strong>
              </p>
              <p>
                {gm.recorded}:{' '}
                <time dateTime={e.recordedAt}>
                  {new Intl.DateTimeFormat('sv-SE', {
                    dateStyle: 'medium',
                    timeStyle: 'long',
                  }).format(new Date(e.recordedAt))}
                </time>
                {e.authorName ? ' · ' + e.authorName : ''}
              </p>
              {e.kind === 'imported_baseline' && <p>{gm.baseline}</p>}
              {e.reason && <p className={styles.text}>{e.reason}</p>}
              <p>
                <strong>{e.snapshot.title}</strong> · {a.types[e.snapshot.type]}{' '}
                · {a.statuses[e.snapshot.status]}
                {e.snapshot.archived ? ' · ' + a.archived : ''}
              </p>
              {e.snapshot.description && (
                <p className={styles.text}>{e.snapshot.description}</p>
              )}
              {e.snapshot.motivation && (
                <p className={styles.text}>{e.snapshot.motivation}</p>
              )}
              {e.snapshot.progressNote && (
                <p className={styles.text}>{e.snapshot.progressNote}</p>
              )}
              <GoalMetrics goal={e.snapshot} />
            </div>
          ))}
        {query.hasNextPage && (
          <Button
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetching}
          >
            {gm.more}
          </Button>
        )}
      </section>
    </Revalidation>
  );
}
