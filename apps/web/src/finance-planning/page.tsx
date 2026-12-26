import { PageHeading } from '../page-help';
import { sm } from '../finance-scenarios/messages';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  useQuery,
  useQueryClient,
  keepPreviousData,
} from '@tanstack/react-query';
import { Button, Field } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  planningView,
  savingsDTO,
  expenseDTO,
  savingsArchivedView,
  expensesArchivedView,
  financeMonth,
} from '@kompass/contracts/finance-planning';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { Revalidation, accessDenied } from '../account/revalidation';
import { Loading } from '../account/shared';
import { WorkspaceFrame, ReadError, styles } from '../planning/shared';
import { money } from '../finance/view';
import { PlanningError, PlanningForm } from './forms';
import { PlanningTotals, RecordCard } from './view';
import { type Kind, type RecordValue, update } from './model';
import { pm } from './messages';
import css from './styles.module.css';
const options = {
  retry: false,
  networkMode: 'always' as const,
  refetchOnReconnect: 'always' as const,
};
export function FinancePlanningPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => (
        <PlanningWorkspace
          key={session.user!.id + id}
          id={id}
          session={session}
        />
      )}
    </WorkspaceFrame>
  );
}
type Editor = {
  key: number;
  kind: Kind;
  id: string;
  initial: RecordValue | undefined;
};
function PlanningWorkspace({ id, session }: { id: string; session: Session }) {
  const actor = session.user!.id,
    root = '/api/workspaces/' + id + '/finance/planning',
    client = useQueryClient();
  const [month, setMonth] = useState<string>(),
    [monthDraft, setMonthDraft] = useState<string>(),
    [monthInvalid, setMonthInvalid] = useState(false),
    [editor, setEditor] = useState<Editor>(),
    [notice, setNotice] = useState(''),
    [error, setError] = useState<unknown>(),
    [pending, setPending] = useState(false);
  const query = useQuery({
    ...options,
    queryKey: ['finance-planning', actor, id, month],
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api(
        root + (month ? '?month=' + month : ''),
        planningView,
        undefined,
        signal,
      ),
  });
  const scope = useRef(new AbortController()),
    sequence = useRef(0),
    currentEditor = useRef(editor),
    focusRevision = useRef(0),
    trigger = useRef<HTMLElement | null>(null),
    refreshButton = useRef<HTMLButtonElement>(null),
    savingsButton = useRef<HTMLButtonElement>(null),
    expensesButton = useRef<HTMLButtonElement>(null),
    restoreFocus = useRef<(() => void) | undefined>(undefined),
    saveFocus = useRef<(target: HTMLElement | null) => void>(() => {});
  currentEditor.current = editor;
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
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  useLayoutEffect(() => {
    if (pending || query.isFetching || query.error) return;
    const restore = restoreFocus.current;
    restoreFocus.current = undefined;
    restore?.();
  });
  const focusGuard = () => {
    const revision = focusRevision.current;
    return (target: HTMLElement | null) => {
      if (revision === focusRevision.current && target?.isConnected)
        target.focus();
    };
  };
  const target = (kind: Kind) => {
    const button =
      kind === 'savings' ? savingsButton.current : expensesButton.current;
    return button && !button.disabled ? button : refreshButton.current;
  };
  const open = (kind: Kind, initial?: RecordValue) => {
    trigger.current = document.activeElement as HTMLElement;
    setNotice('');
    setError(undefined);
    setEditor({
      key: ++sequence.current,
      kind,
      id: initial?.id ?? crypto.randomUUID(),
      initial,
    });
  };
  const close = (key = editor?.key, focus = focusGuard()) => {
    const current = currentEditor.current;
    if (!current || current.key !== key) return;
    const original = trigger.current;
    setEditor(undefined);
    restoreFocus.current = () =>
      focus(
        original?.isConnected &&
          !(original instanceof HTMLButtonElement && original.disabled)
          ? original
          : target(current.kind),
      );
  };
  const refresh = async () => {
    // Initial archive fetches have no cached data and would otherwise be reused.
    // Cancel their old snapshots before reading the post-mutation state.
    await client.cancelQueries({
      queryKey: ['finance-planning-archive', actor, id],
    });
    const [result] = await Promise.all([
      query.refetch(),
      client.refetchQueries({
        queryKey: ['finance-planning-archive', actor, id],
        type: 'active',
      }),
    ]);
    if (result.error) {
      if (accessDenied(result.error) && !scope.current.signal.aborted)
        window.dispatchEvent(new Event(accessChanged));
      throw result.error;
    }
    return result.data!;
  };
  async function mutate(kind: Kind, path: string, body: object) {
    const signal = scope.current.signal;
    try {
      return await api<RecordValue>(
        root + '/' + kind + path,
        kind === 'savings' ? savingsDTO : expenseDTO,
        { method: 'POST', csrf: session.csrfToken, body },
        signal,
      );
    } finally {
      if (!signal.aborted) await refresh().catch(() => {});
    }
  }
  const saved = (key: number, kind: Kind) => {
    if (currentEditor.current?.key !== key) return;
    setEditor(undefined);
    setNotice(pm.saved);
    const focus = saveFocus.current;
    restoreFocus.current = () => focus(target(kind));
  };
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
  const change = (kind: Kind, row: RecordValue, changes: object) =>
    void act(
      () => mutate(kind, '/' + row.id + '/edit', update(row, changes)),
      (focus) => {
        setNotice(pm.saved);
        if (currentEditor.current?.initial?.id === row.id)
          close(currentEditor.current.key, focus);
        else restoreFocus.current = () => focus(target(kind));
      },
    );
  const reload = async (signal: AbortSignal) => {
    const old = editor,
      fresh = await refresh();
    if (signal.aborted || !old || currentEditor.current?.key !== old.key)
      return;
    const initial = fresh[old.kind].find((r) => r.id === old.id);
    if (old.initial && !initial) {
      close();
      setNotice(pm.noLongerEditable);
      return;
    }
    setEditor({
      kind: old.kind,
      key: ++sequence.current,
      id: initial?.id ?? crypto.randomUUID(),
      initial,
    });
  };
  const fallback = query.error ? (
    <ReadError error={query.error} retry={() => void query.refetch()} />
  ) : undefined;
  if (!query.data) return fallback ?? <Loading />;
  const data = query.data;
  return (
    <>
      <header>
        <PageHeading>{pm.title}</PageHeading>
        <p className={styles.lead}>{pm.intro}</p>
        <p>{pm.planningOnly}</p>
        <div className={styles.actions}>
          <Link to={'/workspaces/' + id + '/finance'}>{pm.back}</Link>
          <Link to={'/workspaces/' + id + '/finance/scenarios'}>
            {sm.title}
          </Link>
          <Link to={'/workspaces/' + id + '/goals'}>{pm.goals}</Link>
        </div>
      </header>
      {notice && <p role="status">{notice}</p>}
      <Revalidation
        pending={query.isFetching}
        error={query.error}
        fallback={fallback}
      >
        <div className={css.month}>
          <Field
            label={pm.month}
            type="month"
            min="1900-01"
            max="2200-12"
            value={monthDraft ?? month ?? data.context.month}
            hint={pm.monthHint}
            {...(monthInvalid ? { error: pm.monthInvalid } : {})}
            disabled={!!editor || pending}
            onChange={(e) => {
              const value = e.target.value;
              setMonthDraft(value);
              setMonthInvalid(false);
              if (
                e.target.type === 'month' &&
                financeMonth.safeParse(value).success
              )
                setMonth(value);
            }}
            onBlur={(e) => {
              const value = e.target.value,
                valid = financeMonth.safeParse(value).success;
              setMonthInvalid(!valid);
              if (valid) setMonth(value);
            }}
          />
        </div>
        <div className={styles.actions}>
          <Button
            ref={refreshButton}
            disabled={pending}
            onClick={() => void act(refresh)}
          >
            {pm.refresh}
          </Button>
          {!editor && (
            <>
              <Button
                ref={savingsButton}
                disabled={pending || data.savings.length >= 100}
                onClick={() => open('savings')}
              >
                {pm.newSavings}
              </Button>
              <Button
                ref={expensesButton}
                disabled={pending || data.expenses.length >= 100}
                onClick={() => open('expenses')}
              >
                {pm.newExpense}
              </Button>
            </>
          )}
        </div>
        {(data.savings.length >= 100 || data.expenses.length >= 100) && (
          <p>{pm.limit}</p>
        )}
        <PlanningError error={error} reload={() => void act(refresh)} />
        {editor && (
          <PlanningForm
            key={editor.key}
            id={editor.id}
            kind={editor.kind}
            initial={editor.initial}
            month={data.context.month}
            today={data.context.today}
            cancel={() => close()}
            reload={reload}
            submit={(v) => {
              saveFocus.current = focusGuard();
              return mutate(
                editor.kind,
                editor.initial ? '/' + editor.id + '/edit' : '',
                {
                  ...v,
                  ...(editor.initial
                    ? {
                        archived: editor.initial.archived,
                        expectedVersion: editor.initial.version,
                        ...('paused' in editor.initial
                          ? { paused: editor.initial.paused }
                          : { completed: editor.initial.completed }),
                      }
                    : {}),
                },
              );
            }}
            saved={() => saved(editor.key, editor.kind)}
          />
        )}
        <PlanningTotals totals={data.totals} />
        <p className={css.note}>{pm.allRecords}</p>
        <section aria-label={pm.overdue} className={styles.card}>
          <h2>{pm.overdue}</h2>
          <p>{pm.overdueHint(data.context.today)}</p>
          {data.expenses.filter(
            (r) => !r.completed && r.date < data.context.today,
          ).length === 0 ? (
            <p>{pm.noOverdue}</p>
          ) : (
            <ul className={styles.list}>
              {data.expenses
                .filter((r) => !r.completed && r.date < data.context.today)
                .sort(
                  (a, b) =>
                    a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
                )
                .map((row) => (
                  <li key={row.id} className={css.item}>
                    <strong>{row.title}</strong>
                    <p>
                      {row.date} · {money(row.amount, row.currency)}
                    </p>
                    <Button
                      disabled={pending}
                      onClick={() => open('expenses', row)}
                    >
                      {pm.edit}
                    </Button>
                  </li>
                ))}
            </ul>
          )}
        </section>
        {(['savings', 'expenses'] as const).map((kind) => (
          <Collection
            key={kind}
            kind={kind}
            rows={data[kind]}
            actor={actor}
            workspace={id}
            pending={pending}
            edit={(row) => open(kind, row)}
            change={(row, changes) => change(kind, row, changes)}
          />
        ))}
      </Revalidation>
    </>
  );
}
function Collection({
  kind,
  rows,
  actor,
  workspace,
  pending,
  edit,
  change,
}: {
  kind: Kind;
  rows: RecordValue[];
  actor: string;
  workspace: string;
  pending: boolean;
  edit: (row: RecordValue) => void;
  change: (row: RecordValue, changes: object) => void;
}) {
  const [showArchive, setShowArchive] = useState(false),
    [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const cursor = cursors.at(-1),
    title = pm[kind];
  const archive = useQuery({
    ...options,
    queryKey: ['finance-planning-archive', actor, workspace, kind, cursor],
    enabled: showArchive,
    queryFn: ({ signal }) =>
      api<{ items: RecordValue[]; nextCursor: string | null }>(
        '/api/workspaces/' +
          workspace +
          '/finance/planning/' +
          kind +
          '/archived' +
          (cursor ? '?before=' + cursor : ''),
        kind === 'savings' ? savingsArchivedView : expensesArchivedView,
        undefined,
        signal,
      ),
  });
  useEffect(() => {
    if (accessDenied(archive.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [archive.error]);
  return (
    <>
      <section aria-label={title} className={styles.card}>
        <h2>{title}</h2>
        {rows.length === 0 && (
          <p>{kind === 'savings' ? pm.emptySavings : pm.emptyExpenses}</p>
        )}
        {rows.map((row) => (
          <RecordCard
            key={row.id}
            row={row}
            pending={pending}
            edit={() => edit(row)}
            toggle={() =>
              change(
                row,
                'paused' in row
                  ? { paused: !row.paused }
                  : { completed: !row.completed },
              )
            }
            archive={() => change(row, { archived: true })}
          />
        ))}
        <Button
          disabled={pending}
          onClick={() => {
            setShowArchive((v) => !v);
            setCursors([undefined]);
          }}
        >
          {showArchive ? pm.hideArchive : pm.showArchive}
        </Button>
      </section>
      {showArchive && (
        <section aria-label={pm.archiveTitle(title)} className={styles.card}>
          <h2>{pm.archiveTitle(title)}</h2>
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
            {archive.data ? (
              <>
                {archive.data.items.length === 0 && <p>{pm.emptyArchive}</p>}
                {archive.data.items.map((row) => (
                  <RecordCard
                    key={row.id}
                    row={row}
                    pending={pending}
                    archive={() => change(row, { archived: false })}
                  />
                ))}
                <div className={styles.actions}>
                  <Button
                    disabled={pending || cursors.length === 1}
                    onClick={() => setCursors((v) => v.slice(0, -1))}
                  >
                    {pm.newer}
                  </Button>
                  <Button
                    disabled={pending || !archive.data.nextCursor}
                    onClick={() =>
                      setCursors((v) => [...v, archive.data!.nextCursor!])
                    }
                  >
                    {pm.older}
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
