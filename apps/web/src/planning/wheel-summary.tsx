import { wheelQuestion } from './wheel-question';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '@kompass/design-system';
import { latestWheel } from '@kompass/contracts/planning';
import { api } from '../account/api';
import { wheelMessages as w } from './messages';
import { c } from './comparison-messages';
import css from './wheel.module.css';

export function WheelSummary({
  actor,
  workspace,
  personal,
}: {
  actor: string;
  workspace: string;
  personal: boolean;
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
    return (
      <div>
        <p role="alert">{w.unavailable}</p>
        <Button onClick={() => void query.refetch()}>{w.retry}</Button>
      </div>
    );
  if (query.isPending || query.isFetching)
    return <p role="status">{w.loading}</p>;
  const { latest } = query.data;
  const label = latest ? w.latest : personal ? c.mine : c.group;
  const wheel = '/workspaces/' + workspace + '/wheel';
  const entry = latest?.entries.find((e) => wheelQuestion(e));
  const question = entry && wheelQuestion(entry);
  return (
    <section aria-label={label} className={css.summary}>
      <div className={css.top}>
        <h3>{label}</h3>
        {latest && (
          <time dateTime={latest.assessedOn}>{latest.assessedOn}</time>
        )}
      </div>
      {latest ? (
        <>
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
                  {e.target !== null && (
                    <i style={{ left: e.target * 10 + '%' }} />
                  )}
                </span>
                <span>
                  {e.satisfaction ?? w.missing} · {e.target ?? w.missing}
                </span>
              </li>
            ))}
          </ul>
          {entry && question && (
            <section aria-label={w.prompts} className={css.question}>
              <h4>{w.prompts}</h4>
              <p>
                <strong>{entry.areaTitle}</strong> ·{' '}
                {question === 'gap' && !personal ? w.groupGap : w[question]}
              </p>
            </section>
          )}
        </>
      ) : (
        <p>{personal ? w.empty : w.groupEmpty}</p>
      )}
      <div className={css.wheelLinks}>
        <Link to={wheel + '?new=1'}>{personal ? w.new : w.groupNew}</Link>
        {latest && <Link to={wheel}>{w.openWheel}</Link>}
        {!personal && <Link to={wheel + '?view=partner'}>{c.partner}</Link>}
      </div>
    </section>
  );
}
