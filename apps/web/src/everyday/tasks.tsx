import { PageHeading } from '../page-help';
import { rm } from '../recurrence/messages';
import { TemplateApply } from './templates';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Button, Field, Select } from '@kompass/design-system';
import {
  taskSchema,
  taskFilters,
  taskStatus,
  priority,
  type EverydayView,
  type Task,
  type TaskInput,
} from '@kompass/contracts/everyday';
import type { Session } from '@kompass/contracts/accounts';
import { api } from '../account/api';
import { SaveForm, styles, useEditor } from '../planning/shared';
import { TaskForm, type TaskDraft } from './forms';
import { em } from './messages';
export function Tasks({
  id,
  session,
  data,
  refresh,
}: {
  id: string;
  session: Session;
  data: EverydayView;
  refresh: () => Promise<EverydayView>;
}) {
  const captureInput = useRef<HTMLInputElement>(null);
  const editor = useEditor<TaskDraft>(),
    [showArchived, setShowArchived] = useState(false),
    [filterStatus, setFilterStatus] = useState('all'),
    [filterPriority, setFilterPriority] = useState('all'),
    [capture, setCapture] = useState('');
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const [savingParents, setSavingParents] = useState<TaskDraft[]>([]);
  const [search] = useSearchParams(),
    parsed = taskFilters.safeParse(Object.fromEntries(search));
  const endpoint = '/api/workspaces/' + id + '/tasks';
  const write = (task: Task | null, input: object) =>
    api(endpoint + (task ? '/' + task.id + '/edit' : ''), taskSchema, {
      method: 'POST',
      csrf: session.csrfToken,
      body: task ? { ...input, expectedVersion: task.version } : input,
    });
  if (
    !parsed.success ||
    [...search.keys()].length !== new Set(search.keys()).size
  )
    return <p role="alert">{em.invalidFilter}</p>;
  const project = parsed.data.project
      ? data.projects.find((p) => p.id === parsed.data.project)
      : null,
    goal = parsed.data.goal
      ? data.goals.find((g) => g.id === parsed.data.goal)
      : null;
  if ((parsed.data.project && !project) || (parsed.data.goal && !goal))
    return <p role="alert">{em.invalidFilter}</p>;
  const filtered = data.tasks.filter(
    (t) =>
      (showArchived || !t.archived) &&
      (filterStatus === 'all' || t.status === filterStatus) &&
      (filterPriority === 'all' || t.priority === filterPriority) &&
      (!project || t.projectId === project.id) &&
      (!goal || t.goalId === goal.id),
  );
  const ordered = filtered
    .filter((t) => !filtered.some((p) => p.id === t.parentId))
    .flatMap((t) => [t, ...filtered.filter((c) => c.parentId === t.id)]);
  const update = async (
    task: Task,
    changes: Partial<TaskInput> & { archived?: boolean },
  ) => {
    setBusy((current) => new Set(current).add(task.id));
    try {
      await write(task, { ...task, ...changes });
      await refresh();
    } finally {
      setBusy((current) => {
        const next = new Set(current);
        next.delete(task.id);
        return next;
      });
    }
  };
  const suggestedGoal =
    goal ?? data.goals.find((g) => !g.archived && g.id === project?.goalId);
  const canCapture = !project?.archived && !goal?.archived;
  return (
    <>
      <PageHeading firstStep={canCapture ? captureInput : undefined}>
        {em.tasks}
      </PageHeading>
      <p className={styles.lead}>{em.taskIntro}</p>
      {(project || goal) && (
        <div>
          <p>
            {project?.title}
            {project && goal ? ' · ' : ''}
            {goal?.title}
          </p>
          <Link to={'/workspaces/' + id + '/tasks'}>{em.clearFilters}</Link>
        </div>
      )}
      {canCapture && (
        <SaveForm
          label={em.add}
          action={async () => {
            const submitted = capture;
            await write(null, {
              title: submitted,
              ...(project ? { projectId: project.id } : {}),
              ...(goal ? { goalId: goal.id } : {}),
            });
            setCapture((current) => (current === submitted ? '' : current));
            await refresh();
          }}
        >
          <Field
            ref={captureInput}
            label={em.capture}
            required
            maxLength={80}
            value={capture}
            onChange={(e) => setCapture(e.target.value)}
          />
          {(project || goal) && <p>{em.filteredCapture}</p>}
        </SaveForm>
      )}
      {editor.value !== undefined ? (
        <TaskForm
          key={
            (editor.value.task?.id ?? 'new') +
            '-' +
            editor.value.task?.version +
            '-' +
            editor.value.parentId
          }
          draft={editor.value}
          data={data}
          cancel={() => editor.open(undefined)}
          reload={async () => {
            const fresh = await refresh();
            editor.open({
              ...editor.value!,
              task:
                fresh.tasks.find((t) => t.id === editor.value?.task?.id) ??
                null,
            });
          }}
          save={async (input) => {
            const draft = editor.value!;
            const task = draft.task;
            // A child takes its project and goal from the refreshed parent.
            if (task) setSavingParents((current) => [...current, draft]);
            try {
              await write(
                task,
                task ? { ...input, archived: task.archived } : input,
              );
              editor.finish();
              await refresh();
            } finally {
              if (task)
                setSavingParents((current) =>
                  current.filter((entry) => entry !== draft),
                );
            }
          }}
        />
      ) : (
        <Button
          onClick={() =>
            editor.open({
              task: null,
              projectId: project?.id,
              goalId: suggestedGoal?.id,
            })
          }
        >
          {em.newTask}
        </Button>
      )}
      <div className={styles.actions}>
        <Select
          label={em.filterStatus}
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
        >
          <option value="all">{em.all}</option>
          {taskStatus.options.map((s) => (
            <option key={s} value={s}>
              {em.statuses[s]}
            </option>
          ))}
        </Select>
        <Select
          label={em.filterPriority}
          value={filterPriority}
          onChange={(e) => setFilterPriority(e.target.value)}
        >
          <option value="all">{em.all}</option>
          {priority.options.map((p) => (
            <option key={p} value={p}>
              {em.priorities[p]}
            </option>
          ))}
        </Select>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          {em.showArchived}
        </label>
      </div>
      <p className={styles.meta}>
        {em.asOf}: {data.asOf} · {data.timeZone}
      </p>
      {!ordered.length && <p>{em.emptyTasks}</p>}
      <div className={styles.page}>
        {ordered.map((t) => (
          <article key={t.id} aria-label={t.title} className={styles.card}>
            <h2>{t.title}</h2>
            {t.seriesId && (
              <Link
                to={'/workspaces/' + id + '/recurrence?series=' + t.seriesId}
              >
                {rm.seriesLink}
              </Link>
            )}
            <p>
              {em.statuses[t.status]} · {em.priorities[t.priority]}
              {t.archived ? ' · ' + em.archived : ''}
            </p>
            {t.parentId && (
              <p>
                {em.parent}:{' '}
                {data.tasks.find((p) => p.id === t.parentId)?.title}
              </p>
            )}
            {t.description && <p className={styles.text}>{t.description}</p>}
            {t.assigneeName && (
              <p>
                {em.assignee}: {t.assigneeName}
              </p>
            )}
            {t.plannedDate && (
              <p>
                {em.plannedDate}: {t.plannedDate}
              </p>
            )}
            {t.dueDate && (
              <p>
                {em.dueDate}: {t.dueDate}
                {!t.archived &&
                t.status !== 'completed' &&
                t.status !== 'paused' &&
                t.dueDate < data.asOf
                  ? ' · ' + em.overdue
                  : ''}
              </p>
            )}
            {t.projectId && (
              <p>
                <Link to={'/workspaces/' + id + '/projects/' + t.projectId}>
                  {data.projects.find((p) => p.id === t.projectId)?.title}
                </Link>
              </p>
            )}
            {t.goalId && (
              <p>
                {em.goal}: {data.goals.find((g) => g.id === t.goalId)?.title}
              </p>
            )}
            {t.milestoneId && (
              <p>
                {em.milestone}:{' '}
                {data.milestones.find((m) => m.id === t.milestoneId)?.title}
              </p>
            )}
            <fieldset disabled={busy.has(t.id)} className={styles.controls}>
              <Checklist task={t} update={update} refresh={refresh} />
              <TemplateApply
                key={'template' + t.version}
                templates={data.templates}
                reload={async () => {
                  await refresh();
                }}
                apply={async (templateId) => {
                  setBusy((current) => new Set(current).add(t.id));
                  try {
                    await api(
                      endpoint + '/' + t.id + '/apply-template',
                      taskSchema,
                      {
                        method: 'POST',
                        csrf: session.csrfToken,
                        body: { templateId, expectedVersion: t.version },
                      },
                    );
                    await refresh();
                  } finally {
                    setBusy((current) => {
                      const next = new Set(current);
                      next.delete(t.id);
                      return next;
                    });
                  }
                }}
              />
              <Button onClick={() => editor.open({ task: t })}>
                {em.editTask}
              </Button>
              {!t.parentId && !t.archived && (
                <Button
                  disabled={savingParents.some(
                    (draft) => draft.task?.id === t.id,
                  )}
                  onClick={() =>
                    editor.open({
                      task: null,
                      parentId: t.id,
                      projectId: t.projectId ?? undefined,
                      goalId: t.goalId ?? undefined,
                    })
                  }
                >
                  {em.newChild}
                </Button>
              )}
              <SaveForm
                key={'status' + t.version}
                label={t.status === 'completed' ? em.reopen : em.done}
                reload={async () => {
                  await refresh();
                }}
                action={() =>
                  update(t, {
                    status: t.status === 'completed' ? 'planned' : 'completed',
                  })
                }
              />
              <SaveForm
                key={'archive' + t.version}
                label={t.archived ? em.restoreTask : em.archiveTask}
                reload={async () => {
                  await refresh();
                }}
                action={() => update(t, { archived: !t.archived })}
              />
            </fieldset>
          </article>
        ))}
      </div>
    </>
  );
}
function Checklist({
  task,
  update,
  refresh,
}: {
  task: Task;
  update: (task: Task, changes: Partial<TaskInput>) => Promise<void>;
  refresh: () => Promise<EverydayView>;
}) {
  const [pendingEntry, setPendingEntry] = useState<{
    id: string;
    done: boolean;
  } | null>(null);
  const [pending, setPending] = useState(false),
    [failed, setFailed] = useState(false);
  if (!task.checklist.length) return null;
  return (
    <fieldset className={styles.fieldset} disabled={pending}>
      <legend>{em.checklist}</legend>
      {task.checklist.map((entry) => (
        <label key={entry.id} className={styles.check}>
          <input
            type="checkbox"
            checked={
              pendingEntry?.id === entry.id ? pendingEntry.done : entry.done
            }
            onChange={async (e) => {
              const done = e.target.checked;
              setPendingEntry({ id: entry.id, done });
              setPending(true);
              setFailed(false);
              try {
                await update(task, {
                  checklist: task.checklist.map((x) =>
                    x.id === entry.id ? { ...x, done } : x,
                  ),
                });
              } catch {
                setFailed(true);
              } finally {
                setPending(false);
                setPendingEntry(null);
              }
            }}
          />
          {entry.text}
        </label>
      ))}
      {failed && (
        <div>
          <p role="alert">{em.failed}</p>
          <Button
            onClick={async () => {
              try {
                await refresh();
                setFailed(false);
              } catch {
                setFailed(true);
              }
            }}
          >
            {em.reload}
          </Button>
        </div>
      )}
    </fieldset>
  );
}
