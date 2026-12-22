import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { weeklyView, weekDate } from '@kompass/contracts/weekly';
import { everydayView } from '@kompass/contracts/everyday';
import type { CalendarView } from '@kompass/contracts/calendar';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { accessDenied } from '../account/revalidation';
import { ErrorNotice, Loading } from '../account/shared';
import { weekCopy as w } from './messages';
import css from './week.module.css';

function dayLabel(date: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(date));
}
const options = {
  retry: false,
  networkMode: 'always',
  refetchOnReconnect: 'always',
} as const;

export function PlanningPanel({
  actor,
  id,
  data,
}: {
  actor: string;
  id: string;
  data: CalendarView;
}) {
  const monday = data.from,
    valid = weekDate.safeParse(monday).success;
  const apiRoot = '/api/workspaces/' + id,
    root = '/workspaces/' + id;
  const [expanded, setExpanded] = useState(false);
  const week = useQuery({
    ...options,
    enabled: valid,
    queryKey: ['weekly', actor, id, monday],
    queryFn: ({ signal }) =>
      api(apiRoot + '/weekly/' + monday, weeklyView, undefined, signal),
  });
  const work = useQuery({
    ...options,
    queryKey: ['everyday', actor, id],
    queryFn: ({ signal }) =>
      api(apiRoot + '/everyday/view', everydayView, undefined, signal),
  });
  const denied = accessDenied(week.error) || accessDenied(work.error);
  useEffect(() => {
    if (denied) window.dispatchEvent(new Event(accessChanged));
  }, [denied]);
  if (denied) return null;
  const priorities = week.data?.plan?.priorities ?? [];
  const tasks = (work.data?.tasks ?? [])
    .filter(
      (t) =>
        !t.archived &&
        !t.plannedDate &&
        t.status !== 'paused' &&
        t.status !== 'completed',
    )
    .sort((a, b) => (a.dueDate ?? 'z').localeCompare(b.dueDate ?? 'z'));
  const milestones = data.milestones
    .filter((m) => !m.archived && m.status !== 'completed')
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  return (
    <aside aria-label={w.panel} className={css.panel}>
      <section>
        <h3>{w.priorities}</h3>
        {!valid ? (
          <p>{w.unavailable}</p>
        ) : week.isFetching ? (
          <Loading />
        ) : week.error ? (
          <ErrorNotice error={week.error} retry={() => void week.refetch()} />
        ) : priorities.length ? (
          <ol>
            {priorities.map((p) => (
              <li key={p.id}>{p.title}</li>
            ))}
          </ol>
        ) : (
          <p>{w.emptyPriorities}</p>
        )}
        {valid && <Link to={root + '/week/' + monday}>{w.planLink}</Link>}
      </section>
      <section>
        <h3>{w.tasks}</h3>
        <p>{w.allWeeks}</p>
        {work.isFetching ? (
          <Loading />
        ) : work.error ? (
          <ErrorNotice error={work.error} retry={() => void work.refetch()} />
        ) : tasks.length ? (
          <>
            <ul>
              {tasks.slice(0, expanded ? tasks.length : 5).map((t) => (
                <li key={t.id}>
                  {t.title}
                  {t.dueDate && (
                    <small>
                      {w.upcoming} {dayLabel(t.dueDate)}
                    </small>
                  )}
                </li>
              ))}
            </ul>
            {tasks.length > 5 && (
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? w.less : w.showMore(tasks.length - 5)}
              </button>
            )}
          </>
        ) : (
          <p>{w.emptyTasks}</p>
        )}
        <Link to={root + '/tasks'}>{w.taskLink}</Link>
      </section>
      <section>
        <h3>{w.milestones}</h3>
        {milestones.length ? (
          <ul>
            {milestones.map((m) => (
              <li key={m.id}>
                <Link to={root + '/year/' + m.targetDate.slice(0, 4)}>
                  {m.title}
                </Link>
                <small>{dayLabel(m.targetDate)}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p>{w.emptyMilestones}</p>
        )}
      </section>
    </aside>
  );
}
