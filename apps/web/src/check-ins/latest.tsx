import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@kompass/design-system';
import { latestView } from '@kompass/contracts/check-ins';
import { api } from '../account/api';
import { t } from './messages';
import { Perspective } from './perspective';
import css from './style.module.css';

type Scope = { actor: string; workspace?: string };
function Current({ actor, workspace, group }: Scope & { group: boolean }) {
  const result = useQuery({
    queryKey: ['check-in-latest', actor, workspace ?? 'combined'],
    queryFn: async ({ signal }) => {
      const url =
        '/api/check-ins/latest' +
        (workspace ? '?workspace=' + encodeURIComponent(workspace) : '');
      const data = await api(url, latestView, undefined, signal);
      if (data.actorId !== actor) throw new Error('SESSION_CHANGED');
      return data;
    },
    gcTime: 0,
    retry: false,
    refetchInterval: 15000,
    networkMode: 'always',
    refetchOnWindowFocus: 'always',
  });
  const { refetch } = result;
  useEffect(() => {
    const refresh = () => {
      void refetch();
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refetch]);
  if (result.error)
    return (
      <div role="alert">
        {t.loadError}{' '}
        <Button onClick={() => void result.refetch()}>{t.retry}</Button>
      </div>
    );
  if (result.isFetching || !result.data) return <div aria-busy="true" />;
  const { own, shared } = result.data;
  if (!own && !shared.length) return <p>{group ? t.none : t.intro}</p>;
  return (
    <div className={css.columns}>
      {own && (
        <div>
          <h3>{t.mine}</h3>
          <Perspective value={own} />
        </div>
      )}
      {shared.map((p, i) => (
        <div key={i}>
          <h3>
            {(p.sent ? t.sent : t.received) + p.name} · {p.groupName}
          </h3>
          <Perspective value={p} />
        </div>
      ))}
    </div>
  );
}
export function Latest({
  actor,
  workspace,
  personal,
}: {
  actor: string;
  workspace?: string;
  personal: string;
}) {
  const group = !!workspace && workspace !== personal;
  const [show, setShow] = useState(false);
  const [visible, setVisible] = useState(!document.hidden && navigator.onLine);
  useEffect(() => {
    const hide = () => {
      setShow(false);
      setVisible(false);
    };
    const check = () => {
      if (document.hidden || !navigator.onLine) hide();
      else setVisible(true);
    };
    window.addEventListener('offline', hide);
    window.addEventListener('online', check);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('offline', hide);
      window.removeEventListener('online', check);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  const path = '/workspaces/' + personal + '/check-ins';
  return (
    <section className={css.card} aria-label={t.title}>
      <div className={css.bar}>
        <h2>{t.title}</h2>
        {!group && (
          <div className={css.row}>
            <Link to={path}>{t.fromOverview}</Link>
            <Link className={css.cta} to={path + '?new=1'}>
              {t.start}
            </Link>
          </div>
        )}
      </div>
      {group && (
        <>
          <p>{t.sharedHint}</p>
          <Button aria-expanded={show} onClick={() => setShow(!show)}>
            {show ? t.hide : t.reveal}
          </Button>
        </>
      )}
      {visible && (!group || show) && (
        <Current
          actor={actor}
          {...(workspace ? { workspace } : {})}
          group={group}
        />
      )}
    </section>
  );
}
