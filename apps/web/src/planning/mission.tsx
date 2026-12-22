import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '@kompass/design-system';
import { currentMission, missionHistory } from '@kompass/contracts/planning';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { accessDenied } from '../account/revalidation';
import { Icon } from '../ui/icon';
import { m, missionMessages as text } from './messages';
import css from './mission.module.css';

interface Scope {
  actor: string;
  workspace: string;
}
const readOptions = {
  retry: false,
  networkMode: 'always',
  refetchOnReconnect: 'always',
  gcTime: 0,
} as const;
export const missionKey = ({ actor, workspace }: Scope) =>
  ['mission', actor, workspace] as const;
export function MissionSummary({
  actor,
  workspace,
  personal,
  dashboard = false,
}: Scope & { personal: boolean; dashboard?: boolean }) {
  const query = useQuery({
    ...readOptions,
    queryKey: missionKey({ actor, workspace }),
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + workspace + '/mission',
        currentMission,
        undefined,
        signal,
      ),
  });
  if (query.error)
    return (
      <div className={css.retry}>
        <p>{text.unavailable}</p>
        <Button onClick={() => void query.refetch()}>{text.retry}</Button>
      </div>
    );
  if (query.isPending || query.isFetching)
    return <span className={css.note}>{text.loading}</span>;
  const value = query.data.mission;
  if (!value && !dashboard) return null;
  const label = personal ? text.mine : text.ours;
  return (
    <section aria-label={label} className={css.summary}>
      <Link to={'/workspaces/' + workspace + '/compass'}>
        <Icon name="compass" />
        {label}
        <Icon name="arrow" />
      </Link>
      {value ? (
        <>
          <p className={css.statement}>{value.title}</p>
          {value.description.length > 220 ? (
            <details className={css.expand}>
              <summary>{text.expand}</summary>
              <p className={css.body}>{value.description}</p>
            </details>
          ) : (
            value.description && <p className={css.body}>{value.description}</p>
          )}
        </>
      ) : (
        <p className={css.note}>
          {personal ? text.personalPrompt : text.groupPrompt}
        </p>
      )}
    </section>
  );
}
export function MissionHistory(scope: Scope) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    ...readOptions,
    queryKey: [...missionKey(scope), 'history'],
    enabled: open,
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + scope.workspace + '/mission/history',
        missionHistory,
        undefined,
        signal,
      ),
  });
  useEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className={css.history}
    >
      <summary>{text.history}</summary>
      {open &&
        (query.error ? (
          <Button onClick={() => void query.refetch()}>
            {text.retryHistory}
          </Button>
        ) : query.isFetching || query.isPending ? (
          <p role="status">{text.loading}</p>
        ) : !query.data.versions.length ? (
          <p>{text.emptyHistory}</p>
        ) : (
          <ol>
            {query.data.versions.map((row) => (
              <li key={row.id + '-' + row.version}>
                <p className={css.note}>
                  {text.version(row.version)} ·{' '}
                  {row.recordedAt ? (
                    <time dateTime={row.recordedAt}>
                      {new Date(row.recordedAt).toLocaleString('sv-SE', {
                        dateStyle: 'long',
                        timeStyle: 'short',
                      })}
                    </time>
                  ) : (
                    text.legacy
                  )}
                  {row.archived ? ' · ' + m.archived : ''}
                </p>
                <strong>{row.title}</strong>
                {row.description && (
                  <p className={css.body}>{row.description}</p>
                )}
                {row.desired && (
                  <p className={css.body}>
                    {m.desired} · {row.desired}
                  </p>
                )}
                {row.principles && (
                  <p className={css.body}>
                    {m.principles} · {row.principles}
                  </p>
                )}
              </li>
            ))}
          </ol>
        ))}
    </details>
  );
}
