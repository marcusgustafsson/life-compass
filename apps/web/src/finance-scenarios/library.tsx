import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import {
  savedScenariosView,
  archivedScenariosView,
  savedScenarioDTO,
  type SavedScenario,
} from '@kompass/contracts/capital-scenarios';
import { Button } from '@kompass/design-system';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { Revalidation, accessDenied } from '../account/revalidation';
import { Loading } from '../account/shared';
import { ReadError } from '../planning/shared';
import { Calculator } from './page';
import { scenarioRoot, ScenarioError } from './save-form';
import { sm } from './messages';
import css from './styles.module.css';
const options = {
  retry: false,
  networkMode: 'always' as const,
  refetchOnReconnect: 'always' as const,
};
export function ScenarioWorkspace({
  id,
  session,
}: {
  id: string;
  session: Session;
}) {
  const [notice, setNotice] = useState(''),
    client = useQueryClient(),
    actor = session.user!.id;
  const query = useQuery({
    ...options,
    queryKey: ['capital-scenarios', actor, id],
    queryFn: ({ signal }) =>
      api(scenarioRoot(id), savedScenariosView, undefined, signal),
  });
  useEffect(() => {
    if (accessDenied(query.error)) {
      setNotice('');
      window.dispatchEvent(new Event(accessChanged));
    }
  }, [query.error]);
  const refresh = async () => {
    await client.cancelQueries({
      queryKey: ['capital-scenario-archive', actor, id],
    });
    await Promise.all([
      query.refetch(),
      client.refetchQueries({
        queryKey: ['capital-scenario-archive', actor, id],
        type: 'active',
      }),
    ]);
  };
  const fallback = query.error ? (
    <ReadError error={query.error} retry={() => void refresh()} />
  ) : undefined;
  if (!query.data) return fallback ?? <Loading />;
  return (
    <>
      {notice && <p role="status">{notice}</p>}
      <Revalidation
        pending={query.isFetching}
        error={query.error}
        fallback={fallback}
      >
        <Content
          id={id}
          session={session}
          rows={query.data.items}
          refresh={refresh}
          confirmed={() => {
            setNotice(sm.saved);
            void refresh();
          }}
        />
      </Revalidation>
    </>
  );
}
function Content({
  id,
  session,
  rows,
  refresh,
  confirmed,
}: {
  id: string;
  session: Session;
  rows: SavedScenario[];
  refresh: () => Promise<void>;
  confirmed: () => void;
}) {
  const [editor, setEditor] = useState<{
      key: number;
      row: SavedScenario | undefined;
    }>({ key: 0, row: undefined }),
    [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  const life = useRef(new AbortController()),
    refreshButton = useRef<HTMLButtonElement>(null),
    focusRevision = useRef(0),
    restore = useRef<number | undefined>(undefined);
  useEffect(() => {
    life.current = new AbortController();
    const changed = () => focusRevision.current++;
    document.addEventListener('focusin', changed);
    return () => {
      life.current.abort();
      document.removeEventListener('focusin', changed);
    };
  }, []);
  useLayoutEffect(() => {
    if (restore.current !== undefined && !pending) {
      if (restore.current === focusRevision.current)
        refreshButton.current?.focus();
      restore.current = undefined;
    }
  }, [pending, rows]);
  const change = async (row: SavedScenario) => {
    if (pending) return;
    setPending(true);
    setError(undefined);
    const signal = life.current.signal,
      revision = focusRevision.current;
    try {
      const {
        id: recordId,
        title,
        note,
        modelVersion,
        assumptions,
        version,
      } = row;
      const input = { id: recordId, title, note, modelVersion, assumptions };
      await api(
        scenarioRoot(id) + '/' + row.id + '/edit',
        savedScenarioDTO,
        {
          method: 'POST',
          csrf: session.csrfToken,
          body: { ...input, expectedVersion: version, archived: !row.archived },
        },
        signal,
      );
      if (!signal.aborted) {
        restore.current = revision;
        confirmed();
      }
    } catch (e) {
      if (!signal.aborted) {
        setError(e);
        if (accessDenied(e)) window.dispatchEvent(new Event(accessChanged));
      }
    } finally {
      if (!signal.aborted) setPending(false);
    }
  };
  return (
    <>
      <Calculator
        key={editor.key}
        id={id}
        session={session}
        initialRecord={editor.row}
        capacity={rows.length >= 100}
        confirmed={confirmed}
      />
      <section className={css.card} aria-label={sm.library}>
        <h2>{sm.library}</h2>
        <div className={css.actions}>
          <Button
            ref={refreshButton}
            disabled={pending}
            onClick={() => void refresh()}
          >
            {sm.refresh}
          </Button>
          <Button
            onClick={() =>
              setEditor((v) => ({ key: v.key + 1, row: undefined }))
            }
          >
            {sm.new}
          </Button>
        </div>
        {rows.length >= 100 && <p>{sm.limit}</p>}
        {rows.length === 0 && <p>{sm.empty}</p>}
        <ScenarioError
          error={error}
          reload={() => {
            setError(undefined);
            void refresh();
          }}
        />
        <div className={css.summaries}>
          {rows.map((row) => (
            <ScenarioCard
              key={row.id}
              row={row}
              pending={pending}
              open={() => setEditor((v) => ({ key: v.key + 1, row }))}
              change={() => void change(row)}
            />
          ))}
        </div>
      </section>
      <Archive
        id={id}
        actor={session.user!.id}
        pending={pending}
        capacity={rows.length >= 100}
        change={(row) => void change(row)}
      />
    </>
  );
}
function ScenarioCard({
  row,
  pending,
  open,
  change,
}: {
  row: SavedScenario;
  pending: boolean;
  open?: () => void;
  change: () => void;
}) {
  return (
    <article className={css.libraryItem}>
      <h3>{row.title}</h3>
      <p className={css.note}>
        {sm.summary(row.assumptions.years, row.assumptions.currency)} ·{' '}
        {sm.version(row.version)}
      </p>
      {row.note && <p className={css.noteText}>{row.note}</p>}
      <div className={css.actions}>
        {open && <Button onClick={open}>{sm.open}</Button>}
        <Button disabled={pending} onClick={change}>
          {row.archived ? sm.restore : sm.archive}
        </Button>
      </div>
    </article>
  );
}
function Archive({
  id,
  actor,
  pending,
  capacity,
  change,
}: {
  id: string;
  actor: string;
  pending: boolean;
  capacity: boolean;
  change: (row: SavedScenario) => void;
}) {
  const [show, setShow] = useState(false),
    [cursors, setCursors] = useState<(string | undefined)[]>([undefined]),
    cursor = cursors.at(-1);
  const query = useQuery({
    ...options,
    queryKey: ['capital-scenario-archive', actor, id, cursor],
    enabled: show,
    queryFn: ({ signal }) =>
      api(
        scenarioRoot(id) + '/archived' + (cursor ? '?before=' + cursor : ''),
        archivedScenariosView,
        undefined,
        signal,
      ),
  });
  useEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  return (
    <>
      <Button
        disabled={pending}
        onClick={() => {
          setShow((v) => !v);
          setCursors([undefined]);
        }}
      >
        {show ? sm.hideArchive : sm.showArchive}
      </Button>
      {show && (
        <section aria-label={sm.archived} className={css.card}>
          <h2>{sm.archived}</h2>
          <Revalidation
            pending={query.isFetching}
            error={query.error}
            fallback={
              query.error ? (
                <ReadError
                  error={query.error}
                  retry={() => void query.refetch()}
                />
              ) : undefined
            }
          >
            {query.data ? (
              <>
                {query.data.items.length === 0 && <p>{sm.emptyArchive}</p>}
                <div className={css.summaries}>
                  {query.data.items.map((row) => (
                    <ScenarioCard
                      key={row.id}
                      row={row}
                      pending={pending || capacity}
                      change={() => change(row)}
                    />
                  ))}
                </div>
                <div className={css.actions}>
                  <Button
                    disabled={pending || cursors.length === 1}
                    onClick={() => setCursors((v) => v.slice(0, -1))}
                  >
                    {sm.newer}
                  </Button>
                  <Button
                    disabled={pending || !query.data.nextCursor}
                    onClick={() =>
                      setCursors((v) => [...v, query.data!.nextCursor!])
                    }
                  >
                    {sm.older}
                  </Button>
                </div>
              </>
            ) : (
              <Loading />
            )}
          </Revalidation>
        </section>
      )}
    </>
  );
}
