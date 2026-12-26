import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { disclosures } from '@kompass/contracts/responsibilities';
import { api } from '../account/api';
import { needsReview } from './model';
import { Responses } from './reflection';
import { m, tabs } from './copy';
import css from './style.module.css';

export function WeeklyAnswers({
  actor,
  workspace,
  week,
  members,
}: {
  actor: string;
  workspace: string;
  week: string;
  members: { id: string; name: string }[];
}) {
  const path = '/workspaces/' + workspace + '/responsibilities';
  const query = useQuery({
    queryKey: ['household-shared', actor, workspace, week],
    queryFn: ({ signal }) =>
      api('/api' + path + '/shared/' + week, disclosures, undefined, signal),
    retry: false,
    refetchInterval: 30000,
    gcTime: 0,
  });
  // Never use the author's private query on a planning screen.
  const entries = query.error ? [] : (query.data ?? []);
  return (
    <section className={css.weekly}>
      <div className={css.bar}>
        <h2>{m.title}</h2>
        <div className={css.actions}>
          <Link to={path}>{m.reviewTasks}</Link>
          <Link to={path + '?tab=journal'}>{tabs.journal}</Link>
        </div>
      </div>
      {query.error && <p role="alert">{m.weeklyError}</p>}
      {entries.map((row) => (
        <div key={row.author} className={css.inset}>
          <h3>
            {m.from} {members.find((member) => member.id === row.author)?.name}
          </h3>
          <Responses
            areas={
              row.areaName && row.values.area
                ? [{ id: row.values.area, name: row.areaName }]
                : []
            }
            values={row.values}
          />
          {row.values.area && (
            <Link to={path + '?tab=plan&area=' + row.values.area}>
              {m.planArea}
            </Link>
          )}
        </div>
      ))}
      {entries.some((row) => needsReview(row.values)) && <p>{m.high}</p>}
    </section>
  );
}
