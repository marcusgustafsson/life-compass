import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Select } from '@kompass/design-system';
import {
  goalsSchema,
  annualSummary,
  milestonesRead,
  type Goal,
} from '@kompass/contracts/annual';
import { api } from '../account/api';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { Loading } from '../account/shared';
import { ReadError } from '../planning/shared';
import { a } from '../planning/annual-messages';
import { ProgressRing } from '../visuals/progress';
import css from '../visuals/visuals.module.css';
import { hm as m } from './highlight-messages';
export function GoalCard({
  goal: g,
  workspace,
}: {
  goal: Goal;
  workspace: string;
}) {
  return (
    <article className={css.card} aria-label={g.title}>
      <div className={css.pair}>
        <ProgressRing percent={g.progress.percent} label={g.title} />
        <div>
          <h4>
            <Link to={'/workspaces/' + workspace + '/goals'}>{g.title}</Link>
          </h4>
          <p>{a.statuses[g.status]}</p>
          {(g.type === 'numeric' || g.type === 'financial') && (
            <p>
              {g.current?.replace('.', ',')} / {g.target?.replace('.', ',')}{' '}
              {g.type === 'financial' ? g.currency : g.unit}
            </p>
          )}
          {g.type === 'frequency' && (
            <>
              <p>
                {g.currentCount} / {g.targetCount}
              </p>
              <p>
                {m.period}: {g.periodStart} – {g.periodEnd}
              </p>
            </>
          )}
          {g.type === 'milestone' && (
            <p>
              {g.progress.completed} / {g.progress.eligible} ·{' '}
              {a.types.milestone}
            </p>
          )}
          {g.targetDate && (
            <p>
              {m.date}: {g.targetDate}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
export function WorkspaceHighlights({
  actor,
  workspace,
}: {
  actor: string;
  workspace: string;
}) {
  const root = '/api/workspaces/' + workspace;
  const options = {
    retry: false,
    networkMode: 'always' as const,
    refetchOnReconnect: 'always' as const,
  };
  const goals = useQuery({
    ...options,
    queryKey: ['visual-overview', actor, workspace, 'goals'],
    queryFn: ({ signal }) =>
      api(root + '/goals', goalsSchema, undefined, signal),
  });
  const plans = useQuery({
    ...options,
    queryKey: ['visual-overview', actor, workspace, 'plans'],
    queryFn: ({ signal }) =>
      api(root + '/annual-summary', annualSummary, undefined, signal),
  });
  const [chosen, setChosen] = useState<number>();
  const available = plans.data?.plans ?? [];
  const currentYear = Number(
    new Intl.DateTimeFormat('sv-SE', {
      year: 'numeric',
      timeZone: available[0]?.timeZone ?? 'Europe/Stockholm',
    }).format(new Date()),
  );
  const year = available.some((p) => p.year === chosen)
    ? chosen
    : (available.find((p) => p.year === currentYear)?.year ??
      [...available].sort(
        (a, b) =>
          Math.abs(a.year - currentYear) - Math.abs(b.year - currentYear),
      )[0]?.year);
  const milestones = useQuery({
    ...options,
    queryKey: ['visual-overview', actor, workspace, 'milestones', year],
    enabled: year !== undefined && !plans.isFetching && !plans.isError,
    queryFn: ({ signal }) =>
      api(
        root + '/plans/' + year + '/milestones',
        milestonesRead,
        undefined,
        signal,
      ),
  });
  const error = goals.error ?? plans.error ?? milestones.error;
  useEffect(() => {
    if (accessDenied(error)) window.dispatchEvent(new Event(accessChanged));
  }, [error]);
  const refresh = () => {
    void goals.refetch();
    void plans.refetch();
    if (year !== undefined) void milestones.refetch();
  };
  const pending =
    goals.isFetching ||
    plans.isFetching ||
    (year !== undefined && milestones.isFetching);
  const rows = (goals.data?.goals ?? [])
    .filter((g) => !g.archived && !['completed', 'paused'].includes(g.status))
    .sort(
      (a, b) =>
        (a.targetDate ?? '9999').localeCompare(b.targetDate ?? '9999') ||
        a.title.localeCompare(b.title, 'sv'),
    )
    .slice(0, 4);
  const upcoming = (milestones.data?.milestones ?? [])
    .filter((v) => !v.archived && !['completed', 'paused'].includes(v.status))
    .sort(
      (a, b) =>
        a.targetDate.localeCompare(b.targetDate) ||
        a.title.localeCompare(b.title, 'sv'),
    )
    .slice(0, 6);
  return (
    <Revalidation
      pending={pending}
      error={error}
      fallback={error ? <ReadError error={error} retry={refresh} /> : undefined}
    >
      {!goals.data || !plans.data ? (
        <Loading />
      ) : (
        <div className={css.dashboard}>
          <section aria-label={m.goals}>
            <h3>{m.goals}</h3>
            <p>{m.goalsHint}</p>
            <div className={css.grid}>
              {rows.map((g) => (
                <GoalCard key={g.id} goal={g} workspace={workspace} />
              ))}
            </div>
            {!rows.length && <p>{m.goalsEmpty}</p>}
            <Link to={'/workspaces/' + workspace + '/goals'}>{m.allGoals}</Link>
          </section>
          <section aria-label={m.milestones} className={css.card}>
            <h3>{m.milestones}</h3>
            <p>{m.milestonesHint}</p>
            {year === undefined ? (
              <p>{m.noYear}</p>
            ) : (
              <>
                <Select
                  label={m.year}
                  value={year}
                  onChange={(e) => setChosen(Number(e.target.value))}
                >
                  {available.map((p) => (
                    <option key={p.year} value={p.year}>
                      {p.year}
                    </option>
                  ))}
                </Select>
                {!milestones.data ? (
                  <Loading />
                ) : (
                  <>
                    <ol className={css.timeline}>
                      {upcoming.map((row) => (
                        <li key={row.id}>
                          <time dateTime={row.targetDate}>
                            {row.targetDate}
                          </time>
                          <Link
                            to={'/workspaces/' + workspace + '/year/' + year}
                          >
                            {row.title}
                          </Link>
                          <p>
                            {row.overdue ? m.overdue : a.statuses[row.status]}
                          </p>
                        </li>
                      ))}
                    </ol>
                    {!upcoming.length && <p>{m.milestonesEmpty}</p>}
                  </>
                )}
                <Link to={'/workspaces/' + workspace + '/year/' + year}>
                  {m.openYear}
                </Link>
              </>
            )}
          </section>
        </div>
      )}
    </Revalidation>
  );
}
