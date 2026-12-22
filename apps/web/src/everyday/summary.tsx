import visual from '../visuals/visuals.module.css';
import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { everydaySummary } from '@kompass/contracts/everyday';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { ReadError, styles } from '../planning/shared';
import { sm } from '../food/shopping-messages';
import { em } from './messages';
export function EverydaySummary({
  actor,
  workspace,
}: {
  actor: string;
  workspace: string;
}) {
  const query = useQuery({
      queryKey: ['everyday-summary', actor, workspace],
      queryFn: ({ signal }) =>
        api(
          '/api/workspaces/' + workspace + '/everyday-summary',
          everydaySummary,
          undefined,
          signal,
        ),
      retry: false,
      networkMode: 'always',
      refetchOnReconnect: 'always',
    }),
    denied = useRef(false);
  useEffect(() => {
    if (accessDenied(query.error) && !denied.current) {
      denied.current = true;
      window.dispatchEvent(new Event(accessChanged));
    }
  }, [query.error]);
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  const shopping = query.data.shopping;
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
      <section aria-label={em.summary} className={styles.summary}>
        <h3>{em.summary}</h3>
        <p className={styles.summaryCounts}>
          <span>
            {em.inbox}: <strong>{query.data.inbox}</strong>
          </span>
          <span>
            {em.open}: <strong>{query.data.open}</strong>
          </span>
          <span>
            {em.attention}: <strong>{query.data.attention}</strong>
          </span>
        </p>
        <p className={styles.meta}>
          {em.asOf}: {query.data.asOf} · {query.data.timeZone}
        </p>
        <Link to={'/workspaces/' + workspace + '/tasks'}>{em.tasks}</Link>
        {shopping && (
          <Link
            to={'/workspaces/' + workspace + '/food/shopping/' + shopping.week}
          >
            {shopping.title} · {shopping.assigneeName ?? em.noAssignee}
            {shopping.former && ' · ' + em.former} ·{' '}
            {shopping.plannedDate ?? sm.unscheduled}
          </Link>
        )}
        {query.data.projects.length > 0 && (
          <ul className={visual.grid} style={{ listStyle: 'none', padding: 0 }}>
            {query.data.projects.map((p) => (
              <li key={p.id} className={visual.card}>
                <Link to={'/workspaces/' + workspace + '/projects/' + p.id}>
                  {p.title}
                </Link>
                <p>{em.progress(p.completed, p.eligible, p.paused)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Revalidation>
  );
}
