import { PageHeading } from '../page-help';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { z } from 'zod';
import { Button } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  reminderView,
  reminderContext,
  reminderSchema,
  reminderPreference,
  inboxSchema,
  deliverySchema,
  type Reminder,
} from '@kompass/contracts/reminders';
import { api } from '../account/api';
import { accessChanged } from '../account/privacy';
import { Revalidation, accessDenied } from '../account/revalidation';
import { Loading } from '../account/shared';
import { WorkspaceFrame, ReadError, styles } from '../planning/shared';
import { ReminderForm, ReminderError } from './forms';
import { nm } from './messages';
import { PushSetting } from './push';
import css from './styles.module.css';
export function RemindersPage({ session }: { session: Session }) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => (
        <ReminderWorkspace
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
type Editor = { key: number; id: string; initial: Reminder | undefined };
function ReminderWorkspace({ id, session }: { id: string; session: Session }) {
  const root = '/api/workspaces/' + id + '/reminders',
    actor = session.user!.id;
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]),
    [includeDismissed, setIncludeDismissed] = useState(false);
  const cursor = cursors.at(-1);
  const context = useQuery({
    ...options,
    queryKey: ['reminder-context', actor, id],
    queryFn: ({ signal }) =>
      api(root + '/context', reminderContext, undefined, signal),
  });
  const query = useQuery({
    ...options,
    queryKey: ['reminders', actor, id],
    queryFn: ({ signal }) => api(root, reminderView, undefined, signal),
  });
  const history = useQuery({
    ...options,
    queryKey: ['reminder-inbox', actor, id, cursor, includeDismissed],
    queryFn: ({ signal }) =>
      api(
        root +
          '/inbox?includeDismissed=' +
          String(includeDismissed) +
          (cursor ? '&before=' + cursor : ''),
        inboxSchema,
        undefined,
        signal,
      ),
  });
  const scope = useRef(new AbortController());
  useEffect(() => {
    scope.current = new AbortController();
    return () => scope.current.abort();
  }, []);
  useEffect(() => {
    if ([context.error, query.error, history.error].some(accessDenied))
      window.dispatchEvent(new Event(accessChanged));
  }, [context.error, query.error, history.error]);
  const [editor, setEditor] = useState<Editor>(),
    [notice, setNotice] = useState(''),
    [pending, setPending] = useState(false),
    [error, setError] = useState<unknown>();
  const sequence = useRef(0),
    trigger = useRef<HTMLElement | null>(null),
    createButton = useRef<HTMLButtonElement>(null),
    inboxHeading = useRef<HTMLHeadingElement>(null);
  const focusRevision = useRef(0);
  useEffect(() => {
    const changed = () => {
      focusRevision.current++;
    };
    document.addEventListener('focusin', changed);
    return () => {
      changed();
      document.removeEventListener('focusin', changed);
    };
  }, []);
  const focusGuard = () => {
    const revision = focusRevision.current;
    return (target: HTMLElement | null) => {
      if (revision === focusRevision.current && target?.isConnected)
        target.focus();
    };
  };
  const saveFocus = useRef<(target: HTMLElement | null) => void>(() => {});
  const currentEditor = useRef(editor);
  currentEditor.current = editor;
  const open = (initial?: Reminder) => {
    trigger.current = document.activeElement as HTMLElement;
    setNotice('');
    setError(undefined);
    setEditor({
      key: ++sequence.current,
      id: initial?.id ?? crypto.randomUUID(),
      initial,
    });
  };
  const close = (key = editor?.key, focus = focusGuard()) => {
    if (currentEditor.current?.key !== key) return;
    const target = trigger.current;
    setEditor(undefined);
    requestAnimationFrame(() =>
      focus(target?.isConnected ? target : createButton.current),
    );
  };
  const refresh = async () => {
    const results = await Promise.all([
      context.refetch(),
      query.refetch(),
      history.refetch(),
    ]);
    const denial = results.map((r) => r.error).find(accessDenied);
    if (denial && !scope.current.signal.aborted)
      window.dispatchEvent(new Event(accessChanged));
    const failure = results.find((r) => r.error)?.error;
    if (failure) throw failure;
    return results[1].data!;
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
      if (!signal.aborted) await refresh();
    }
  }
  async function act(
    action: () => Promise<unknown>,
    done?: (focus: (target: HTMLElement | null) => void) => void,
  ) {
    if (pending) return;
    const signal = scope.current.signal;
    const focus = focusGuard();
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
    if (signal.aborted || !editor) return;
    const initial = fresh.reminders.find((r) => r.id === editor.id);
    if (
      editor.initial &&
      (!initial || !['pending', 'retry'].includes(initial.state))
    ) {
      if (currentEditor.current?.key === editor.key) {
        close();
        setNotice(nm.noLongerEditable);
      }
      return;
    }
    setEditor((current) =>
      current?.key !== editor.key
        ? current
        : {
            key: ++sequence.current,
            id: editor.id,
            initial,
          },
    );
  };
  const readError = context.error ?? query.error;
  const fallback = readError ? (
    <ReadError error={readError} retry={() => void act(refresh)} />
  ) : undefined;
  if (!context.data || !query.data) return fallback ?? <Loading />;
  const data = query.data;
  return (
    <>
      <header>
        <PageHeading>{nm.title}</PageHeading>
        <p className={styles.lead}>{nm.intro}</p>
      </header>
      <Revalidation
        pending={context.isFetching || query.isFetching}
        error={readError}
        fallback={fallback}
      >
        <section className={styles.card}>
          <p>{data.preference.enabled ? nm.on : nm.off}</p>
          <p>{nm.disableHint}</p>
          <div className={styles.actions}>
            <Button
              disabled={pending}
              onClick={() =>
                void act(
                  () =>
                    mutate(root + '/preferences', reminderPreference, {
                      enabled: !data.preference.enabled,
                      expectedVersion: data.preference.version,
                    }),
                  (focus) => {
                    if (data.preference.enabled) close(editor?.key, focus);
                  },
                )
              }
            >
              {data.preference.enabled ? nm.disable : nm.enable}
            </Button>
            <Button disabled={pending} onClick={() => void act(refresh)}>
              {nm.refresh}
            </Button>
          </div>
        </section>
        <PushSetting csrf={session.csrfToken} />
        <ReminderError error={error} reload={() => void act(refresh)} />
        {notice && <p role="status">{notice}</p>}
        {data.preference.enabled && !editor && (
          <div>
            <Button
              ref={createButton}
              onClick={() => open()}
              disabled={pending || data.reminders.length >= 100}
            >
              {nm.create}
            </Button>
            {data.reminders.length >= 100 && <p>{nm.limit}</p>}
          </div>
        )}
        {editor && (
          <ReminderForm
            key={editor.key}
            id={editor.id}
            initial={editor.initial}
            timeZone={context.data.timeZone}
            localNow={context.data.localNow}
            cancel={() => close()}
            reload={reload}
            submit={(value) => {
              saveFocus.current = focusGuard();
              return mutate(
                root + (editor.initial ? '/' + editor.id + '/edit' : ''),
                reminderSchema,
                {
                  ...value,
                  ...(editor.initial
                    ? { expectedVersion: editor.initial.version }
                    : {}),
                },
              );
            }}
            saved={() => {
              setEditor((current) =>
                current?.key === editor.key ? undefined : current,
              );
              setNotice(nm.saved);
              const focus = saveFocus.current;
              requestAnimationFrame(() => focus(createButton.current));
            }}
          />
        )}
        <div className={css.layout}>
          <section aria-labelledby="reminder-pending" className={styles.card}>
            <h2 id="reminder-pending">{nm.pending}</h2>
            {data.reminders.length === 0 && <p>{nm.empty}</p>}
            {data.reminders.map((row) => (
              <article key={row.id} aria-label={row.title} className={css.item}>
                <h3>{row.title}</h3>
                <Timing value={row} />
                <p>{nm.states[row.state]}</p>
                <WeekLink workspace={id} week={row.weekStart} />
                <div className={styles.actions}>
                  {row.state === 'failed' ? (
                    <Button
                      disabled={pending}
                      onClick={() =>
                        void act(() =>
                          mutate(
                            root + '/' + row.id + '/retry',
                            reminderSchema,
                            { expectedVersion: row.version },
                          ),
                        )
                      }
                    >
                      {nm.retry}
                    </Button>
                  ) : (
                    <Button disabled={pending} onClick={() => open(row)}>
                      {nm.edit}
                    </Button>
                  )}
                  <Button
                    disabled={pending}
                    onClick={() =>
                      void act(
                        () =>
                          mutate(
                            root + '/' + row.id + '/cancel',
                            reminderSchema,
                            { expectedVersion: row.version },
                          ),
                        (focus) => focus(createButton.current),
                      )
                    }
                  >
                    {nm.cancel}
                  </Button>
                </div>
              </article>
            ))}
          </section>
          <section aria-labelledby="reminder-inbox" className={styles.card}>
            <h2 id="reminder-inbox" ref={inboxHeading} tabIndex={-1}>
              {nm.inbox}
            </h2>
            <label className={css.checkbox}>
              <input
                type="checkbox"
                checked={includeDismissed}
                onChange={(e) => {
                  setIncludeDismissed(e.target.checked);
                  setCursors([undefined]);
                }}
              />
              {nm.includeDismissed}
            </label>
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
                  {history.data.items.length === 0 && <p>{nm.emptyInbox}</p>}
                  {history.data.items.map((row) => (
                    <article
                      key={row.id}
                      aria-label={row.title}
                      className={css.item}
                    >
                      <h3>{row.title}</h3>
                      <Timing value={row} />
                      <p>{nm.delivered(row.deliveredAt)}</p>
                      <WeekLink workspace={id} week={row.weekStart} />
                      {row.dismissed ? (
                        <p>{nm.dismissed}</p>
                      ) : (
                        <Button
                          disabled={pending}
                          onClick={() =>
                            void act(
                              () =>
                                mutate(
                                  root + '/deliveries/' + row.id + '/dismiss',
                                  deliverySchema,
                                  {},
                                ),
                              (focus) => focus(inboxHeading.current),
                            )
                          }
                        >
                          {nm.dismiss}
                        </Button>
                      )}
                    </article>
                  ))}
                  <div className={styles.actions}>
                    <Button
                      disabled={cursors.length === 1 || pending}
                      onClick={() => setCursors((old) => old.slice(0, -1))}
                    >
                      {nm.newer}
                    </Button>
                    <Button
                      disabled={!history.data.nextCursor || pending}
                      onClick={() =>
                        setCursors((old) => [...old, history.data!.nextCursor!])
                      }
                    >
                      {nm.older}
                    </Button>
                  </div>
                </>
              )}
            </Revalidation>
          </section>
        </div>
      </Revalidation>
    </>
  );
}
function Timing({
  value,
}: {
  value: { localStart: string; sourceOffset: string; timeZone: string };
}) {
  return (
    <p>
      {value.localStart.replace('T', ' ')} UTC{value.sourceOffset} (
      {value.timeZone})
    </p>
  );
}
function WeekLink({
  workspace,
  week,
}: {
  workspace: string;
  week: string | null;
}) {
  return week ? (
    <p>
      <Link to={'/workspaces/' + workspace + '/week/' + week}>
        {nm.openWeek}
      </Link>
    </p>
  ) : null;
}
