import { ProgressRing } from '../visuals/progress';
import visual from '../visuals/visuals.module.css';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { annualSummary } from '@kompass/contracts/annual';
import { api } from '../account/api';
import { Revalidation } from '../account/revalidation';
import { Loading } from '../account/shared';
import { ReadError } from './shared';
import { mi, summaryMessages as m } from './annual-messages';
export function AnnualSummary({
  workspace,
  actor,
}: {
  workspace: string;
  actor: string;
}) {
  const query = useQuery({
    queryKey: ['annual-summary', actor, workspace],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + workspace + '/annual-summary',
        annualSummary,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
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
      {query.data.plans.length > 0 && (
        <section aria-label={m.title}>
          <h3>{m.title}</h3>
          <ul className={visual.grid} style={{ listStyle: 'none', padding: 0 }}>
            {query.data.plans.map((p) => (
              <li key={p.year} className={visual.card}>
                <div className={visual.pair}>
                  <ProgressRing
                    percent={p.progress.percent}
                    label={m.open(p.year, p.theme)}
                  />
                  <div>
                    <Link to={'/workspaces/' + workspace + '/year/' + p.year}>
                      {m.open(p.year, p.theme)}
                    </Link>
                    <p>
                      {mi.progress(
                        p.progress.completed,
                        p.progress.eligible,
                        p.progress.paused,
                        p.progress.percent,
                      )}
                    </p>
                    {p.lastReview && (
                      <p>
                        {m.latest}: {p.lastReview.periodStart} –{' '}
                        {p.lastReview.periodEnd}
                      </p>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Revalidation>
  );
}
