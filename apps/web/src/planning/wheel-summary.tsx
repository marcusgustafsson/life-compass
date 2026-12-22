import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '@kompass/design-system';
import { latestWheel } from '@kompass/contracts/planning';
import { api } from '../account/api';
import { wheelMessages as w } from './messages';
import css from './wheel.module.css';

export function WheelSummary({
  actor,
  workspace,
}: {
  actor: string;
  workspace: string;
}) {
  const query = useQuery({
    queryKey: ['latest-wheel', actor, workspace],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + workspace + '/assessments/latest',
        latestWheel,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    gcTime: 0,
    refetchOnReconnect: 'always',
  });
  if (query.error)
    return <Button onClick={() => void query.refetch()}>{w.retry}</Button>;
  const latest = query.data?.latest;
  if (!latest || query.isFetching) return null;
  return (
    <section aria-label={w.latest} className={css.summary}>
      <div className={css.top}>
        <h3>{w.latest}</h3>
        <time dateTime={latest.assessedOn}>{latest.assessedOn}</time>
      </div>
      <p>
        {w.modes.satisfaction} · {w.modes.target}
      </p>
      <ul className={css.mini}>
        {latest.entries.map((e, i) => (
          <li key={i}>
            <span>{e.areaTitle}</span>
            <span className={css.track} aria-hidden="true">
              {e.satisfaction !== null && (
                <span style={{ width: e.satisfaction * 10 + '%' }} />
              )}
              {e.target !== null && <i style={{ left: e.target * 10 + '%' }} />}
            </span>
            <span>
              {e.satisfaction ?? w.missing} · {e.target ?? w.missing}
            </span>
          </li>
        ))}
      </ul>
      <Link to={'/workspaces/' + workspace + '/wheel'}>{w.openWheel}</Link>
    </section>
  );
}
