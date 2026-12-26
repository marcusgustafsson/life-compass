import { useEffect, type RefObject, type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Field, Select } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import type { WorkspaceSummary } from '@kompass/contracts/overview';
import {
  tasksRead,
  taskSchema,
  taskUpdate,
  type Task,
  type TaskInput,
} from '@kompass/contracts/everyday';
import { sv } from '../messages/sv';
import { selectorLabel } from '../workspace-navigation';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation, accessDenied } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { ReadError } from '../planning/shared';
import { em } from '../everyday/messages';
import { Icon } from '../ui/icon';
import { ChecklistRow } from './checklist-row';
import { list as l } from './checklist-messages';
import css from './checklist.module.css';

import { b } from './board-messages';
import type { Board } from './board-data';
type Timeline = {
  week: Board | undefined;
  input: RefObject<HTMLInputElement | null>;
  onSaved: (task: Task) => void;
  refreshWeek: () => Promise<unknown>;
};
export function TaskChecklist({
  session,
  initial,
  workspaces,
  pending,
  error,
  ...timeline
}: Timeline & {
  pending: boolean;
  error: unknown;
  session: Session;
  initial: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
}) {
  const [selected, setSelected] = useState(initial.id);
  const [whole, setWhole] = useState(false);
  const today =
    timeline.week?.tasks.filter(
      (t) =>
        !t.archived &&
        t.status !== 'paused' &&
        t.plannedDate === timeline.week?.asOf,
    ) ?? [];
  const daily = !whole && today.length > 0;
  const scope = workspaces.find((w) => w.id === selected) ?? initial;
  const selector =
    workspaces.length > 1 ? (
      <Select
        label={daily ? b.saveIn : l.scope}
        value={scope.id}
        onChange={(e) => {
          setSelected(e.target.value);
        }}
      >
        {workspaces.map((w) => (
          <option key={w.id} value={w.id}>
            {w.kind === 'personal'
              ? selectorLabel(w, workspaces)
              : sv.group(selectorLabel(w, workspaces))}
          </option>
        ))}
      </Select>
    ) : (
      <strong>{selectorLabel(scope, workspaces)}</strong>
    );
  const privacy = (
    <p className={css.meta}>
      <Icon name={scope.kind === 'personal' ? 'lock' : 'people'} />
      {scope.kind === 'personal' ? (daily ? b.private : l.private) : l.shared}
    </p>
  );
  return (
    <section hidden={!!error} className={css.panel} aria-label={em.checklist}>
      <Revalidation pending={pending} error={error}>
        <div className={css.content}>
          <div className={css.head}>
            <h2>
              <Icon name="tasks" />
              {daily ? b.today : em.checklist}
            </h2>
            {daily ? (
              <Button
                className={css.quick}
                onClick={() => timeline.input.current?.focus()}
              >
                {b.addToday}
              </Button>
            ) : (
              selector
            )}
          </div>
          {!daily && privacy}
          <WorkspaceTasks
            destination={
              daily && (
                <>
                  <div className={css.head}>{selector}</div>
                  {privacy}
                </>
              )
            }
            switchView={
              today.length > 0 && (
                <Button
                  className={css.textButton}
                  onClick={() => setWhole(!whole)}
                >
                  {daily ? b.all : b.today}
                </Button>
              )
            }
            key={scope.id}
            session={session}
            id={scope.id}
            workspaces={workspaces}
            daily={daily ? today : null}
            {...timeline}
          />
        </div>
      </Revalidation>
    </section>
  );
}

type Read = ReturnType<typeof tasksRead.parse>;
const rank = { high: 0, normal: 1, low: 2 };
function order(a: Task, b: Task) {
  const when = (t: Task) =>
    [t.dueDate, t.plannedDate].filter(Boolean).sort()[0] ?? '9999-12-31';
  return (
    when(a).localeCompare(when(b)) ||
    rank[a.priority] - rank[b.priority] ||
    a.title.localeCompare(b.title, 'sv-SE')
  );
}
function WorkspaceTasks({
  session,
  id,
  workspaces,
  daily,
  week,
  destination,
  switchView,
  input,
  onSaved,
  refreshWeek,
}: Timeline & {
  session: Session;
  id: string;
  workspaces: WorkspaceSummary[];
  daily: Task[] | null;
  destination: ReactNode;
  switchView: ReactNode;
}) {
  const actor = session.user!.id;
  const client = useQueryClient();
  const queryKey = ['overview-tasks', actor, id];
  const endpoint = '/api/workspaces/' + id + '/tasks';
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => api(endpoint, tasksRead, undefined, signal),
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const [showDone, setShowDone] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState(false);
  const [notice, setNotice] = useState('');
  const [latest, setLatest] = useState('');
  const [recent, setRecent] = useState<Set<string>>(new Set());
  const [undo, setUndo] = useState<
    Record<string, { version: number; status: Task['status'] }>
  >({});

  useEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  const reload = async () => {
    const [result] = await Promise.all([query.refetch(), refreshWeek()]);
    if (result.isSuccess) setFailure(false);
  };
  const fallback = (
    <ReadError error={query.error} retry={() => void reload()} />
  );
  if (!query.data) return query.error ? fallback : <Loading />;
  const asOf = daily && week ? week.asOf : query.data.asOf;
  const tasks = daily ?? query.data.tasks;
  const previous = (t: Task) =>
    undo[t.id]?.version === t.version ? undo[t.id]?.status : undefined;
  const visible = tasks.filter((t) => !t.archived && t.status !== 'paused');
  const open = visible.filter((t) => t.status !== 'completed').length;
  const done = visible.length - open;
  const justChecked = (t: Task) => recent.has(t.id) && previous(t);
  const expandedList = expanded || showDone;
  const rows = visible
    .filter(
      (t) => daily || t.status !== 'completed' || showDone || justChecked(t),
    )
    .sort((a, b) => {
      const bucket = (t: Task) =>
        t.status === 'completed' && showDone ? 0 : t.id === latest ? 1 : 2;
      return bucket(a) - bucket(b) || order(a, b);
    });
  async function save(task: Task | null, changes: Partial<TaskInput>) {
    const body = task
      ? taskUpdate.parse({ ...task, ...changes, expectedVersion: task.version })
      : changes;
    const destination = task?.workspaceId ?? id;
    const key = ['overview-tasks', actor, destination];
    const saved = await api(
      '/api/workspaces/' +
        destination +
        '/tasks' +
        (task ? '/' + task.id + '/edit' : ''),
      taskSchema,
      { method: 'POST', csrf: session.csrfToken, body },
    );
    if (saved.workspaceId !== destination)
      throw new Error('Workspace mismatch');
    if (
      task &&
      saved.status === 'completed' &&
      (task.status !== 'completed' || previous(task))
    ) {
      if (task.status !== 'completed')
        setRecent((last) => new Set(last).add(task.id));
      setUndo((last) => ({
        ...last,
        [task.id]: {
          version: saved.version,
          status: previous(task) ?? task.status,
        },
      }));
    }
    if (!task) {
      setLatest(saved.id);
      setShowDone(false);
    }
    if (
      task?.status === 'completed' &&
      saved.status !== 'completed' &&
      done === 1
    )
      setShowDone(false);
    onSaved(saved);
    client.setQueriesData<Read>({ queryKey: key, exact: true }, (old) => {
      if (!old) return old;
      const existing = old.tasks.find((t) => t.id === saved.id);
      if (existing && existing.version > saved.version) return old;
      return {
        ...old,
        tasks: existing
          ? old.tasks.map((t) => (t.id === saved.id ? saved : t))
          : [saved, ...old.tasks],
      };
    });
    if (client.isFetching({ queryKey: key }))
      void client.invalidateQueries({ queryKey: key });
    for (const prefix of ['everyday-summary', 'everyday'])
      void client.invalidateQueries({ queryKey: [prefix, actor, destination] });
    setNotice(
      !task
        ? l.added(saved.title)
        : task.status === saved.status
          ? l.saved(saved.title)
          : saved.status === 'completed'
            ? l.checked(saved.title)
            : l.reopened(saved.title),
    );
  }
  const composer = (
    <>
      {destination}{' '}
      <form
        className={css.create}
        onSubmit={async (e) => {
          e.preventDefault();
          if (saving || !title.trim()) return;
          setSaving(true);
          setFailure(false);
          try {
            await save(null, {
              title: title.trim(),
              ...(daily ? { plannedDate: asOf, status: 'planned' } : {}),
            });
            setTitle('');
            input.current?.focus();
          } catch {
            setFailure(true);
          } finally {
            setSaving(false);
          }
        }}
      >
        <Field
          ref={input}
          label={em.newTask}
          placeholder={l.example}
          value={title}
          readOnly={saving}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={80}
        />
        <Button type="submit" disabled={saving || !title.trim()}>
          {l.add}
        </Button>
      </form>
      {failure && (
        <div role="alert">
          {l.failed} <Button onClick={() => void reload()}>{em.reload}</Button>
        </div>
      )}
    </>
  );
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      reserveSpace
      fallback={query.error ? fallback : undefined}
    >
      <div className={css.body}>
        {!daily && composer}
        <div className={css.line}>
          <strong>{l.remaining(open)}</strong>
          {switchView}
          {!daily && done > 0 && (
            <Button
              className={css.textButton}
              aria-pressed={showDone}
              onClick={() => {
                if (showDone) setRecent(new Set());
                setShowDone(!showDone);
              }}
            >
              {showDone ? l.hideDone : l.showDone(done)}
            </Button>
          )}
        </div>
        <span role="status" className={css.sr}>
          {notice}
        </span>
        {!rows.length ? (
          <p className={css.meta}>{l.empty}</p>
        ) : (
          <ul className={css.rows}>
            {(expandedList ? rows : rows.slice(0, 5)).map((t) => (
              <ChecklistRow
                key={t.id}
                task={t}
                asOf={asOf}
                personal={session.user!.personalWorkspaceId === t.workspaceId}
                source={
                  daily && workspaces.length > 1
                    ? selectorLabel(
                        workspaces.find((w) => w.id === t.workspaceId)!,
                        workspaces,
                      )
                    : undefined
                }
                reopen={previous(t) ?? 'planned'}
                save={save}
                reload={reload}
              />
            ))}
          </ul>
        )}
        {daily && composer}
        <div className={css.line}>
          {!showDone && rows.length > 5 && (
            <Button
              className={css.textButton}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? l.less : l.many(rows.length)}
            </Button>
          )}
          <Link to={'/workspaces/' + id + '/tasks'}>
            {l.settings}
            <Icon name="arrow" />
          </Link>
        </div>
      </div>
    </Revalidation>
  );
}
