import { ProgressRing } from '../visuals/progress';
import visual from '../visuals/visuals.module.css';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { annualSummary } from '@kompass/contracts/annual';
import { api } from '../account/api';
import { Revalidation } from '../account/revalidation';
import { Loading } from '../account/shared';
import { ReadError } from './shared';
import { summaryMessages as m } from './annual-messages';
export function AnnualSummary({
  workspace,
  actor,
  disclosureClass,
}: {
  workspace: string;
  actor: string;
  disclosureClass?: string | undefined;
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
  const plans = (
    <ul className={visual.annual} style={{ listStyle: 'none', padding: 0 }}>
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
                {m.summary(
                  p.progress.completed,
                  p.progress.eligible,
                  p.progress.paused,
                )}
              </p>
              {p.lastReview && (
                <p>
                  {m.latest}{' '}
                  <time dateTime={p.lastReview.periodStart}>
                    {p.lastReview.periodStart}
                  </time>{' '}
                  –{' '}
                  <time dateTime={p.lastReview.periodEnd}>
                    {p.lastReview.periodEnd}
                  </time>
                </p>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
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
      {query.data.plans.length > 0 &&
        (disclosureClass ? (
          <details className={disclosureClass}>
            <summary>{m.title}</summary>
            {plans}
          </details>
        ) : (
          <section aria-label={m.title}>
            <h3>{m.title}</h3>
            {plans}
          </section>
        ))}
    </Revalidation>
  );
}
