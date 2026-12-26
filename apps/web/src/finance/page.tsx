import { PageHeading } from '../page-help';
import { sm } from '../finance-scenarios/messages';
import { pm } from '../finance-planning/messages';
import { historyMessages } from './history-messages';
import { FinancialHistory } from './history-chart';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { z } from 'zod';
import { Button } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  accountDTO,
  financeContext,
  balanceView,
  archivedView,
  snapshotDTO,
  snapshotList,
  snapshotPreview,
  type FinanceAccount,
} from '@kompass/contracts/finance';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { Revalidation, accessDenied } from '../account/revalidation';
import { Loading } from '../account/shared';
import { WorkspaceFrame, ReadError, styles } from '../planning/shared';
import { AccountForm, SnapshotForm, FinanceError } from './forms';
import { Totals, SnapshotDetails, money } from './view';
import { fm } from './messages';
import css from './styles.module.css';
export function FinancePage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => (
        <FinanceWorkspace
          key={session.user!.id + id}
          id={id}
          session={session}
        />
      )}
    </WorkspaceFrame>
  );
}
const options = {
  retry: false,
  networkMode: 'always' as const,
  refetchOnReconnect: 'always' as const,
};
type Editor =
  | {
      key: number;
      kind: 'account';
      id: string;
      initial: FinanceAccount | undefined;
    }
  | { key: number; kind: 'snapshot' };
function FinanceWorkspace({ id, session }: { id: string; session: Session }) {
  const root = '/api/workspaces/' + id + '/finance',
    actor = session.user!.id;
  const [showArchive, setShowArchive] = useState(false),
    [archiveCursors, setArchiveCursors] = useState<(string | undefined)[]>([
      undefined,
    ]),
    [historyCursors, setHistoryCursors] = useState<(string | undefined)[]>([
      undefined,
    ]);
  const archiveCursor = archiveCursors.at(-1),
    historyCursor = historyCursors.at(-1);
  const context = useQuery({
    ...options,
    queryKey: ['finance-context', actor, id],
    queryFn: ({ signal }) =>
      api(root + '/context', financeContext, undefined, signal),
  });
  const query = useQuery({
    ...options,
    queryKey: ['finance-accounts', actor, id],
    queryFn: ({ signal }) =>
      api(root + '/accounts', balanceView, undefined, signal),
  });
  const archive = useQuery({
    ...options,
    queryKey: ['finance-archive', actor, id, archiveCursor],
    enabled: showArchive,
    queryFn: ({ signal }) =>
      api(
        root + '/archived' + (archiveCursor ? '?before=' + archiveCursor : ''),
        archivedView,
        undefined,
        signal,
      ),
  });
  const history = useQuery({
    ...options,
    queryKey: ['finance-history', actor, id, historyCursor],
    queryFn: ({ signal }) =>
      api(
        root + '/snapshots' + (historyCursor ? '?before=' + historyCursor : ''),
        snapshotList,
        undefined,
        signal,
      ),
  });
  const scope = useRef(new AbortController()),
    focusRevision = useRef(0);
  useEffect(() => {
    scope.current = new AbortController();
    const changed = () => {
      focusRevision.current++;
    };
    document.addEventListener('focusin', changed);
    return () => {
      scope.current.abort();
      changed();
      document.removeEventListener('focusin', changed);
    };
  }, []);
  useEffect(() => {
    if (
      [context.error, query.error, archive.error, history.error].some(
        accessDenied,
      )
    )
      window.dispatchEvent(new Event(accessChanged));
  }, [context.error, query.error, archive.error, history.error]);
  const [editor, setEditor] = useState<Editor>(),
    [notice, setNotice] = useState(''),
    [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  const sequence = useRef(0),
    currentEditor = useRef(editor),
    trigger = useRef<HTMLElement | null>(null),
    createButton = useRef<HTMLButtonElement>(null),
    snapshotButton = useRef<HTMLButtonElement>(null),
    restoreFocus = useRef<(() => void) | undefined>(undefined);
  // Ref targets and enabled/visible states are only reliable after a commit.
  // A browser animation frame can run before React commits an async update.
  useLayoutEffect(() => {
    if (
      pending ||
      context.isFetching ||
      query.isFetching ||
      context.error ||
      query.error
    )
      return;
    const restore = restoreFocus.current;
    restoreFocus.current = undefined;
    restore?.();
  });
  currentEditor.current = editor;
  const focusGuard = () => {
    const revision = focusRevision.current;
    return (target: HTMLElement | null) => {
      if (revision === focusRevision.current && target?.isConnected)
        target.focus();
    };
  };
  const saveFocus = useRef<(target: HTMLElement | null) => void>(() => {});
  const accountFocusTarget = () =>
    createButton.current?.disabled
      ? snapshotButton.current
      : createButton.current;
  const open = (kind: 'account' | 'snapshot', initial?: FinanceAccount) => {
    trigger.current = document.activeElement as HTMLElement;
    setNotice('');
    setError(undefined);
    setEditor(
      kind === 'account'
        ? {
            key: ++sequence.current,
            kind,
            id: initial?.id ?? crypto.randomUUID(),
            initial,
          }
        : { key: ++sequence.current, kind },
    );
  };
  const close = (key = editor?.key, focus = focusGuard()) => {
    if (currentEditor.current?.key !== key) return;
    const target = trigger.current,
      kind = currentEditor.current?.kind;
    setEditor(undefined);
    restoreFocus.current = () =>
      focus(
        target?.isConnected
          ? target
          : kind === 'snapshot'
            ? snapshotButton.current
            : accountFocusTarget(),
      );
  };
  const refresh = async () => {
    const results = await Promise.all([
      context.refetch(),
      query.refetch(),
      history.refetch(),
      ...(showArchive ? [archive.refetch()] : []),
    ]);
    const denial = results.map((r) => r.error).find(accessDenied);
    if (denial && !scope.current.signal.aborted)
      window.dispatchEvent(new Event(accessChanged));
    const failure = results.find((r) => r.error)?.error;
    if (failure) throw failure;
    return results[1]!.data as z.infer<typeof balanceView>;
  };
  async function mutate<T>(target: string, schema: z.ZodType<T>, body: object) {
    const signal = scope.current.signal;
    try {
      return await api(
        target,
        schema,
        { method: 'POST', csrf: session.csrfToken, body },
        signal,
      );
    } finally {
      // Query fallbacks own read errors; reconciliation must not replace the
      // confirmed write result or its original conflict/transport error.
      if (!signal.aborted) await refresh().catch(() => {});
    }
  }
  async function act(
    action: () => Promise<unknown>,
    done?: (focus: (target: HTMLElement | null) => void) => void,
  ) {
    if (pending) return;
    const signal = scope.current.signal,
      focus = focusGuard();
    setPending(true);
    setError(undefined);
    setNotice('');
    try {
      await action();
      if (!signal.aborted) done?.(focus);
    } catch (e) {
      if (!signal.aborted) setError(e);
    } finally {
      if (!signal.aborted) setPending(false);
    }
  }
  const reload = async (signal: AbortSignal) => {
    const fresh = await refresh();
    if (
      signal.aborted ||
      editor?.kind !== 'account' ||
      currentEditor.current?.key !== editor.key
    )
      return;
    const initial = fresh.accounts.find((row) => row.id === editor.id);
    if (editor.initial && !initial) {
      close();
      setNotice(fm.noLongerEditable);
      return;
    }
    setEditor({
      kind: 'account',
      key: ++sequence.current,
      id: initial?.id ?? crypto.randomUUID(),
      initial,
    });
  };
  const saved = (key: number, kind: 'account' | 'snapshot') => {
    if (currentEditor.current?.key !== key) return;
    setEditor(undefined);
    setNotice(kind === 'account' ? fm.saved : fm.captured);
    if (kind === 'snapshot') setHistoryCursors([undefined]);
    const focus = saveFocus.current;
    restoreFocus.current = () =>
      focus(kind === 'account' ? accountFocusTarget() : snapshotButton.current);
  };
  const toggleArchive = (row: FinanceAccount) =>
    void act(
      () =>
        mutate(root + '/accounts/' + row.id + '/edit', accountDTO, {
          id: row.id,
          title: row.title,
          kind: row.kind,
          note: row.note,
          currency: row.currency,
          amount: row.amount,
          archived: !row.archived,
          expectedVersion: row.version,
        }),
      (focus) => {
        if (editor?.kind === 'account' && editor.initial?.id === row.id)
          close(editor.key, focus);
        else restoreFocus.current = () => focus(accountFocusTarget());
      },
    );
  const readError = context.error ?? query.error;
  const fallback = readError ? (
    <ReadError error={readError} retry={() => void act(refresh)} />
  ) : undefined;
  if (!context.data || !query.data) return fallback ?? <Loading />;
  const data = query.data;
  return (
    <>
      <header>
        <PageHeading>{fm.title}</PageHeading>
        <p className={styles.lead}>{fm.intro}</p>
        <div className={styles.actions}>
          <Link to={'/workspaces/' + id + '/finance/scenarios'}>
            {sm.title}
          </Link>
          <Link to={'/workspaces/' + id + '/finance/planning'}>{pm.title}</Link>
        </div>
      </header>
      <Revalidation
        pending={context.isFetching || query.isFetching}
        error={readError}
        fallback={fallback}
      >
        <div className={styles.actions}>
          <Button disabled={pending} onClick={() => void act(refresh)}>
            {fm.refresh}
          </Button>
          {!editor && (
            <>
              <Button
                ref={createButton}
                disabled={pending || data.accounts.length >= 100}
                onClick={() => open('account')}
              >
                {fm.newAccount}
              </Button>
              <Button
                ref={snapshotButton}
                disabled={pending}
                onClick={() => open('snapshot')}
              >
                {fm.newSnapshot}
              </Button>
            </>
          )}
        </div>
        {data.accounts.length >= 100 && <p>{fm.limit}</p>}
        <FinanceError error={error} reload={() => void act(refresh)} />
        {notice && <p role="status">{notice}</p>}
        {editor?.kind === 'account' && (
          <AccountForm
            key={editor.key}
            id={editor.id}
            initial={editor.initial}
            cancel={() => close()}
            reload={reload}
            submit={(value) => {
              saveFocus.current = focusGuard();
              return mutate(
                root +
                  '/accounts' +
                  (editor.initial ? '/' + editor.id + '/edit' : ''),
                accountDTO,
                {
                  ...value,
                  ...(editor.initial
                    ? {
                        archived: editor.initial.archived,
                        expectedVersion: editor.initial.version,
                      }
                    : {}),
                },
              );
            }}
            saved={() => saved(editor.key, 'account')}
          />
        )}
        {editor?.kind === 'snapshot' && (
          <SnapshotForm
            key={editor.key}
            asOf={context.data.asOf}
            cancel={() => close()}
            preview={(value, signal) =>
              api(
                root + '/snapshot-preview',
                snapshotPreview,
                { method: 'POST', csrf: session.csrfToken, body: value },
                signal,
              )
            }
            submit={(value) => {
              saveFocus.current = focusGuard();
              return mutate(root + '/snapshots', snapshotDTO, value);
            }}
            saved={() => saved(editor.key, 'snapshot')}
          />
        )}
        <Totals values={data.totals} labelled />
        <section aria-label={historyMessages.title} className={styles.card}>
          <h2>{historyMessages.title}</h2>
          <Revalidation
            pending={history.isFetching}
            error={history.error}
            fallback={
              history.error ? (
                <ReadError
                  error={history.error}
                  retry={() => void history.refetch()}
                />
              ) : undefined
            }
          >
            {history.data && !history.error && (
              <FinancialHistory rows={history.data.items} />
            )}
          </Revalidation>
        </section>
        <section aria-label={fm.accounts} className={styles.card}>
          <h2>{fm.accounts}</h2>
          {data.accounts.length === 0 && <p>{fm.empty}</p>}
          {data.accounts.map((row) => (
            <article key={row.id} aria-label={row.title} className={css.item}>
              <h3>{row.title}</h3>
              <p>
                {row.kind === 'asset' ? fm.asset : fm.liability} ·{' '}
                {money(row.amount, row.currency)}
              </p>
              {row.note && <p className={css.note}>{row.note}</p>}
              <div className={styles.actions}>
                <Button disabled={pending} onClick={() => open('account', row)}>
                  {fm.edit}
                </Button>
                <Button disabled={pending} onClick={() => toggleArchive(row)}>
                  {fm.archive}
                </Button>
              </div>
            </article>
          ))}
          <Button
            disabled={pending}
            onClick={() => {
              setShowArchive((old) => !old);
              setArchiveCursors([undefined]);
            }}
          >
            {showArchive ? fm.hideArchive : fm.showArchive}
          </Button>
        </section>
        {showArchive && (
          <section aria-label={fm.archived} className={styles.card}>
            <h2>{fm.archived}</h2>
            <Revalidation
              pending={archive.isFetching}
              error={archive.error}
              fallback={
                archive.error ? (
                  <ReadError
                    error={archive.error}
                    retry={() => void archive.refetch()}
                  />
                ) : undefined
              }
            >
              {!archive.data ? (
                <Loading />
              ) : (
                <>
                  {archive.data.items.length === 0 && <p>{fm.emptyArchive}</p>}
                  {archive.data.items.map((row) => (
                    <article
                      key={row.id}
                      aria-label={row.title}
                      className={css.item}
                    >
                      <h3>{row.title}</h3>
                      <p>
                        {row.kind === 'asset' ? fm.asset : fm.liability} ·{' '}
                        {money(row.amount, row.currency)}
                      </p>
                      {row.note && <p className={css.note}>{row.note}</p>}
                      <Button
                        disabled={pending}
                        onClick={() => toggleArchive(row)}
                      >
                        {fm.restore}
                      </Button>
                    </article>
                  ))}
                  <div className={styles.actions}>
                    <Button
                      disabled={archiveCursors.length === 1 || pending}
                      onClick={() =>
                        setArchiveCursors((old) => old.slice(0, -1))
                      }
                    >
                      {fm.newerAccounts}
                    </Button>
                    <Button
                      disabled={!archive.data.nextCursor || pending}
                      onClick={() =>
                        setArchiveCursors((old) => [
                          ...old,
                          archive.data!.nextCursor!,
                        ])
                      }
                    >
                      {fm.olderAccounts}
                    </Button>
                  </div>
                </>
              )}
            </Revalidation>
          </section>
        )}
        <section aria-label={fm.goals} className={styles.card}>
          <h2>{fm.goals}</h2>
          <p>{fm.goalHint}</p>
          {data.financialGoals.length === 0 && <p>{fm.noGoals}</p>}
          {data.financialGoals.map((goal) => (
            <article key={goal.id} className={css.item}>
              <h3>{goal.title}</h3>
              <p>
                {goal.current} / {goal.target} {goal.currency}
              </p>
              <Link to={'/workspaces/' + id + '/goals'}>{fm.openGoal}</Link>
            </article>
          ))}
        </section>
        <section aria-label={fm.history} className={styles.card}>
          <h2>{fm.history}</h2>
          <Button
            disabled={history.isFetching}
            onClick={() => void history.refetch()}
          >
            {fm.refreshHistory}
          </Button>
          <Revalidation
            pending={history.isFetching}
            error={history.error}
            fallback={
              history.error ? (
                <ReadError
                  error={history.error}
                  retry={() => void history.refetch()}
                />
              ) : undefined
            }
          >
            {!history.data ? (
              <Loading />
            ) : (
              <>
                {history.data.items.length === 0 && <p>{fm.emptyHistory}</p>}
                {history.data.items.map((row) => (
                  <article
                    key={row.id}
                    aria-label={fm.historyLabel(row.asOf, row.revision)}
                    className={css.item}
                  >
                    <h3>
                      {row.asOf} · {fm.version(row.revision)}
                    </h3>
                    <p>{fm.recorded(row.recordedAt, row.authorName)}</p>
                    <Totals values={row.totals} />
                    <SnapshotDetails actor={actor} workspace={id} id={row.id} />
                  </article>
                ))}
                <div className={styles.actions}>
                  <Button
                    disabled={historyCursors.length === 1 || pending}
                    onClick={() => setHistoryCursors((old) => old.slice(0, -1))}
                  >
                    {fm.newerHistory}
                  </Button>
                  <Button
                    disabled={!history.data.nextCursor || pending}
                    onClick={() =>
                      setHistoryCursors((old) => [
                        ...old,
                        history.data!.nextCursor!,
                      ])
                    }
                  >
                    {fm.olderHistory}
                  </Button>
                </div>
              </>
            )}
          </Revalidation>
        </section>
      </Revalidation>
    </>
  );
}
