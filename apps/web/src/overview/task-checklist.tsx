import { useEffect, useRef, useState } from 'react';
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

export function TaskChecklist({
  session,
  initial,
  workspaces,
}: {
  session: Session;
  initial: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
}) {
  const [selected, setSelected] = useState(initial.id);
  const scope = workspaces.find((w) => w.id === selected) ?? initial;
  return (
    <section className={css.panel} aria-label={em.checklist}>
      <div className={css.head}>
        <h2>
          <Icon name="tasks" />
          {em.checklist}
        </h2>
        {workspaces.length > 1 ? (
          <Select
            label={l.scope}
            value={scope.id}
            onChange={(e) => setSelected(e.target.value)}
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
        )}
      </div>
      <p className={css.meta}>
        <Icon name={scope.kind === 'personal' ? 'lock' : 'people'} />
        {scope.kind === 'personal' ? l.private : l.shared}
      </p>
      <WorkspaceTasks key={scope.id} session={session} id={scope.id} />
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
function WorkspaceTasks({ session, id }: { session: Session; id: string }) {
  const actor = session.user!.id;
  const client = useQueryClient();
  const queryKey = ['overview-tasks', actor, id];
  const endpoint = '/api/workspaces/' + id + '/tasks';
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) =>
      api(endpoint + '?view=checklist', tasksRead, undefined, signal),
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
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (accessDenied(query.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [query.error]);
  const reload = async () => {
    const result = await query.refetch();
    if (result.isSuccess) setFailure(false);
  };
  const fallback = (
    <ReadError error={query.error} retry={() => void reload()} />
  );
  if (!query.data) return query.error ? fallback : <Loading />;
  const { tasks, asOf } = query.data;
  const previous = (t: Task) =>
    undo[t.id]?.version === t.version ? undo[t.id]?.status : undefined;
  const visible = tasks.filter((t) => !t.archived && t.status !== 'paused');
  const open = visible.filter((t) => t.status !== 'completed').length;
  const done = visible.length - open;
  const justChecked = (t: Task) => recent.has(t.id) && previous(t);
  const expandedList = expanded || showDone;
  const rows = visible
    .filter((t) => t.status !== 'completed' || showDone || justChecked(t))
    .sort((a, b) => {
      const bucket = (t: Task) =>
        t.status === 'completed' && showDone ? 0 : t.id === latest ? 1 : 2;
      return bucket(a) - bucket(b) || order(a, b);
    });
  async function save(task: Task | null, changes: Partial<TaskInput>) {
    const body = task
      ? taskUpdate.parse({ ...task, ...changes, expectedVersion: task.version })
      : changes;
    const saved = await api(
      endpoint + (task ? '/' + task.id + '/edit' : ''),
      taskSchema,
      { method: 'POST', csrf: session.csrfToken, body },
    );
    if (saved.workspaceId !== id) throw new Error('Workspace mismatch');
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
    client.setQueriesData<Read>({ queryKey, exact: true }, (old) => {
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
    if (client.isFetching({ queryKey }))
      void client.invalidateQueries({ queryKey });
    for (const key of ['everyday-summary', 'everyday'])
      void client.invalidateQueries({ queryKey: [key, actor, id] });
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
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      reserveSpace
      fallback={query.error ? fallback : undefined}
    >
      <div className={css.body}>
        <form
          className={css.create}
          onSubmit={async (e) => {
            e.preventDefault();
            if (saving || !title.trim()) return;
            setSaving(true);
            setFailure(false);
            try {
              await save(null, { title: title.trim() });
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
            {l.failed}{' '}
            <Button onClick={() => void reload()}>{em.reload}</Button>
          </div>
        )}
        <div className={css.line}>
          <strong>{l.remaining(open)}</strong>
          {done > 0 && (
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
                personal={session.user!.personalWorkspaceId === id}
                reopen={previous(t) ?? 'planned'}
                save={save}
                reload={reload}
              />
            ))}
          </ul>
        )}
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
