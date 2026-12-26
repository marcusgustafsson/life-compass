import { m as responsibilities } from '../responsibilities/copy';
import { d } from '../direction/messages';
import { family } from '../family/messages';
import { r } from '../planning/reflection-messages';
import { t } from '../check-ins/messages';
import { f } from '../food/messages';
import { fm } from '../finance/messages';
import { nm } from '../reminders/messages';
import { wm } from '../weekly/messages';
import { rm } from '../recurrence/messages';
import { cm } from '../calendar/messages';
import { em } from '../everyday/messages';
import { gm } from './goal-messages';
import { a } from '../planning/annual-messages';
import { Revalidation } from '../account/revalidation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, NavLink, useLocation, useParams } from 'react-router';
import type { Session } from '@kompass/contracts/accounts';
import { overviewSchema } from '@kompass/contracts/overview';
import { Button } from '@kompass/design-system';
import { api, ApiError } from '../account/api';
import { Loading, ErrorNotice } from '../account/shared';
import { m } from './messages';
import styles from './styles.module.css';
export { styles };
export function WorkspaceFrame({
  session,
  children,
}: {
  session: Session;
  children: (id: string) => ReactNode;
}) {
  const { id, year } = useParams();
  const location = useLocation();
  const navigation = useRef<HTMLElement>(null);
  const query = useQuery({
    queryKey: ['planning-workspace', session.user!.id, id],
    queryFn: ({ signal }) =>
      api('/api/overview/' + id, overviewSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  useEffect(() => {
    const rail = navigation.current;
    if (!rail) return;
    const reveal = () => {
      const focused = document.activeElement;
      const target =
        focused instanceof HTMLElement && rail.contains(focused)
          ? focused
          : rail.querySelector<HTMLElement>('[aria-current="page"]');
      if (target)
        rail.scrollLeft =
          target.offsetLeft - (rail.clientWidth - target.offsetWidth) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [location.pathname, location.search, query.isFetching]);
  if (query.error && !query.data)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  const workspace = query.data.workspaces[0]!;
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
      <div className={styles.page} key={id}>
        <p className={styles.context}>
          <span>
            {workspace.kind === 'personal' ? m.personal : workspace.name}
          </span>
          <Link className={styles.changeWorkspace} to={'/overview/' + id}>
            {m.overview}
          </Link>
        </p>
        <nav
          ref={navigation}
          aria-label={m.overview}
          className={styles.workspaceNavigation}
        >
          <NavLink to={'/overview/' + id}>{m.overview}</NavLink>
          <Link
            to={'/workspaces/' + id + '/compass'}
            aria-current={
              location.pathname.endsWith('/compass') &&
              new URLSearchParams(location.search).get('exercises') !== '1'
                ? 'page'
                : undefined
            }
          >
            {m.compass}
          </Link>
          <Link
            to={'/workspaces/' + id + '/compass?exercises=1'}
            aria-current={
              location.pathname.endsWith('/compass') &&
              new URLSearchParams(location.search).get('exercises') === '1'
                ? 'page'
                : undefined
            }
          >
            {m.exerciseMenu}
          </Link>
          <NavLink to={'/workspaces/' + id + '/relationship'}>
            {r.title}
          </NavLink>
          <NavLink to={'/workspaces/' + id + '/check-ins'}>{t.title}</NavLink>
          <NavLink to={'/workspaces/' + id + '/wheel'}>{m.wheel}</NavLink>
          <NavLink to={'/workspaces/' + id + '/family'}>{family.title}</NavLink>
          <NavLink
            to={
              '/workspaces/' +
              id +
              '/year/' +
              (year ?? new Date().getFullYear())
            }
          >
            {a.annual}
          </NavLink>
          <NavLink to={'/workspaces/' + id + '/dreams'}>{d.dreams}</NavLink>
          <NavLink
            to={
              '/workspaces/' +
              id +
              '/history/' +
              (year ?? new Date().getFullYear())
            }
          >
            {d.history}
          </NavLink>
          <NavLink to={'/workspaces/' + id + '/goals'}>{gm.title}</NavLink>
          <NavLink to={'/workspaces/' + id + '/tasks'}>{em.tasks}</NavLink>
          <NavLink to={'/workspaces/' + id + '/projects'}>
            {em.projects}
          </NavLink>
          <NavLink to={'/workspaces/' + id + '/calendar'}>{cm.title}</NavLink>
          <NavLink to={'/workspaces/' + id + '/week'}>{wm.title}</NavLink>
          {workspace.kind === 'group' && (
            <NavLink to={'/workspaces/' + id + '/responsibilities'}>
              {responsibilities.title}
            </NavLink>
          )}
          <NavLink to={'/workspaces/' + id + '/food'}>{f.title}</NavLink>
          <NavLink to={'/workspaces/' + id + '/reminders'}>{nm.title}</NavLink>
          <NavLink to={'/workspaces/' + id + '/finance'}>{fm.title}</NavLink>
          <NavLink to={'/workspaces/' + id + '/recurrence'}>{rm.title}</NavLink>
          <NavLink to={'/workspaces/' + id + '/shared'}>{m.shared}</NavLink>
        </nav>
        {children(id!)}
      </div>
    </Revalidation>
  );
}
export function ReadError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <div className={styles.page}>
      {error instanceof ApiError && error.status === 404 ? (
        <p role="alert">{m.unavailable}</p>
      ) : (
        <ErrorNotice error={error} retry={retry} />
      )}
      <Link to="/overview">{m.overview}</Link>
    </div>
  );
}
export function SaveForm({
  children,
  action,
  label = m.save,
  disabled = false,
  reload,
  secondary,
  messages,
}: {
  children?: ReactNode;
  action: (data: FormData) => Promise<void>;
  label?: string;
  disabled?: boolean;
  reload?: () => Promise<void>;
  secondary?: ReactNode;
  messages?: Readonly<Record<string, string>>;
}) {
  const [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  return (
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending || disabled) return;
        const data = new FormData(e.currentTarget);
        setPending(true);
        setError(undefined);
        try {
          await action(data);
        } catch (e) {
          setError(e);
        } finally {
          setPending(false);
        }
      }}
    >
      <fieldset disabled={pending} className={styles.formFields}>
        {children}
      </fieldset>
      <div className={styles.actions}>
        <Button
          type="submit"
          disabled={pending || disabled}
          aria-busy={pending}
        >
          {label}
        </Button>
        {secondary}
      </div>
      {pending && <p role="status">{m.saving}</p>}
      {error !== undefined && (
        <div role="alert">
          <p>
            {error instanceof ApiError && messages?.[error.code]
              ? messages[error.code]
              : error instanceof ApiError && error.code === 'PREVIEW_CHANGED'
                ? m.previewChanged
                : error instanceof ApiError && error.status === 409
                  ? m.conflict
                  : m.failed}
          </p>
          {error instanceof ApiError && error.status === 409 && reload && (
            <Button
              type="button"
              onClick={async () => {
                try {
                  await reload();
                } catch (e) {
                  setError(e);
                }
              }}
            >
              {m.reload}
            </Button>
          )}
        </div>
      )}
    </form>
  );
}

// A completion belongs to the editor instance that submitted it. Reopening
// even the same record creates a new instance whose draft must survive.
export function useEditor<T>() {
  const [entry, setEntry] = useState<{ value: T }>();
  return {
    value: entry?.value,
    open: (value: T | undefined) =>
      setEntry(value === undefined ? undefined : { value }),
    replace: (value: T) =>
      setEntry((current) => (current === entry ? { value } : current)),
    finish: () =>
      setEntry((current) => (current === entry ? undefined : current)),
  };
}
