import { useState } from 'react';
import { Button, Field, Textarea, Select } from '@kompass/design-system';
import {
  projectStatus,
  taskStatus,
  priority,
  type Project,
  type ProjectInput,
  type Task,
  type TaskInput,
  type EverydayView,
} from '@kompass/contracts/everyday';
import { SaveForm, styles } from '../planning/shared';
import { em } from './messages';
const value = (d: FormData, k: string) => String(d.get(k) ?? '');
const links = (d: FormData) => ({
  areaId: value(d, 'areaId') || null,
  goalId: value(d, 'goalId') || null,
  assigneeId: value(d, 'assigneeId') || null,
});
function Links({
  item,
  data,
}: {
  item: {
    areaId?: string | null;
    goalId?: string | null;
    assigneeId?: string | null;
    assigneeName?: string | null;
  } | null;
  data: EverydayView;
}) {
  return (
    <>
      <Select label={em.area} name="areaId" defaultValue={item?.areaId ?? ''}>
        <option value="">{em.noArea}</option>
        {data.areas
          .filter(
            (x) => x.kind === 'area' && (!x.archived || x.id === item?.areaId),
          )
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
      </Select>
      <Select label={em.goal} name="goalId" defaultValue={item?.goalId ?? ''}>
        <option value="">{em.noGoal}</option>
        {data.goals
          .filter((x) => !x.archived || x.id === item?.goalId)
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
      </Select>
      <Select
        label={em.assignee}
        name="assigneeId"
        defaultValue={item?.assigneeId ?? ''}
      >
        <option value="">{em.noAssignee}</option>
        {item?.assigneeId &&
          !data.assignees.some((x) => x.id === item.assigneeId) && (
            <option value={item.assigneeId}>
              {item.assigneeName} · {em.former}
            </option>
          )}
        {data.assignees.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </Select>
    </>
  );
}
export function ProjectForm({
  project,
  data,
  save,
  reload,
  cancel,
}: {
  project: Project | null;
  data: EverydayView;
  save: (input: ProjectInput) => Promise<void>;
  reload: () => Promise<void>;
  cancel: () => void;
}) {
  const [start, setStart] = useState(project?.startDate ?? '');
  return (
    <section className={styles.card}>
      <SaveForm
        label={em.saveProject}
        reload={reload}
        action={(d) =>
          save({
            title: value(d, 'title'),
            description: value(d, 'description'),
            outcome: value(d, 'outcome'),
            ...links(d),
            status: value(d, 'status') as ProjectInput['status'],
            startDate: value(d, 'startDate') || null,
            targetDate: value(d, 'targetDate') || null,
          })
        }
        secondary={
          <Button type="button" onClick={cancel}>
            {em.cancel}
          </Button>
        }
      >
        <Field
          label={em.projectTitle}
          name="title"
          required
          maxLength={80}
          defaultValue={project?.title ?? ''}
        />
        <Textarea
          label={em.description}
          name="description"
          maxLength={4000}
          defaultValue={project?.description ?? ''}
        />
        <Textarea
          label={em.outcome}
          name="outcome"
          maxLength={4000}
          defaultValue={project?.outcome ?? ''}
        />
        <Links item={project} data={data} />
        <Select
          label={em.status}
          name="status"
          defaultValue={project?.status ?? 'planned'}
        >
          {projectStatus.options.map((x) => (
            <option key={x} value={x}>
              {em.statuses[x]}
            </option>
          ))}
        </Select>
        <Field
          label={em.startDate}
          name="startDate"
          type="date"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        <Field
          label={em.targetDate}
          name="targetDate"
          type="date"
          min={start || undefined}
          defaultValue={project?.targetDate ?? ''}
        />
      </SaveForm>
    </section>
  );
}
export type TaskDraft = {
  task: Task | null;
  parentId?: string | undefined;
  projectId?: string | undefined;
  goalId?: string | undefined;
};
export function TaskForm({
  draft,
  data,
  save,
  reload,
  cancel,
}: {
  draft: TaskDraft;
  data: EverydayView;
  save: (input: TaskInput) => Promise<void>;
  reload: () => Promise<void>;
  cancel: () => void;
}) {
  const task = draft.task,
    [entries, setEntries] = useState(task?.checklist ?? []);
  const parentId = task?.parentId ?? draft.parentId ?? '',
    hasChildren = data.tasks.some((t) => t.parentId === task?.id);
  return (
    <section className={styles.card}>
      <SaveForm
        label={em.saveTask}
        reload={reload}
        action={(d) =>
          save({
            title: value(d, 'title'),
            description: value(d, 'description'),
            ...links(d),
            dueDate: value(d, 'dueDate') || null,
            plannedDate: value(d, 'plannedDate') || null,
            priority: value(d, 'priority') as TaskInput['priority'],
            status: value(d, 'status') as TaskInput['status'],
            projectId: value(d, 'projectId') || null,
            milestoneId: value(d, 'milestoneId') || null,
            parentId: value(d, 'parentId') || null,
            checklist: entries,
          })
        }
        secondary={
          <Button type="button" onClick={cancel}>
            {em.cancel}
          </Button>
        }
      >
        <Field
          label={em.taskTitle}
          name="title"
          required
          maxLength={80}
          defaultValue={task?.title ?? ''}
        />
        <Textarea
          label={em.description}
          name="description"
          maxLength={4000}
          defaultValue={task?.description ?? ''}
        />
        <Select
          label={em.status}
          name="status"
          defaultValue={task?.status ?? 'inbox'}
        >
          {taskStatus.options.map((x) => (
            <option key={x} value={x}>
              {em.statuses[x]}
            </option>
          ))}
        </Select>
        <Select
          label={em.priority}
          name="priority"
          defaultValue={task?.priority ?? 'normal'}
        >
          {priority.options.map((x) => (
            <option key={x} value={x}>
              {em.priorities[x]}
            </option>
          ))}
        </Select>
        <Field
          label={em.plannedDate}
          name="plannedDate"
          type="date"
          defaultValue={task?.plannedDate ?? ''}
        />
        <Field
          label={em.dueDate}
          name="dueDate"
          type="date"
          defaultValue={task?.dueDate ?? ''}
        />
        <Links item={task ?? { goalId: draft.goalId ?? null }} data={data} />
        <Select
          label={em.project}
          name="projectId"
          defaultValue={task?.projectId ?? draft.projectId ?? ''}
        >
          <option value="">{em.noProject}</option>
          {data.projects
            .filter((p) => !p.archived || p.id === task?.projectId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
        </Select>
        <Select
          label={em.milestone}
          name="milestoneId"
          defaultValue={task?.milestoneId ?? ''}
        >
          <option value="">{em.noMilestone}</option>
          {data.milestones
            .filter((p) => !p.archived || p.id === task?.milestoneId)
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} · {p.targetDate}
              </option>
            ))}
        </Select>
        <Select label={em.parent} name="parentId" defaultValue={parentId}>
          <option value="">{em.noParent}</option>
          {!hasChildren &&
            data.tasks
              .filter(
                (p) =>
                  !p.parentId &&
                  p.id !== task?.id &&
                  (!p.archived || p.id === parentId),
              )
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
        </Select>
        <fieldset className={styles.fieldset}>
          <legend>{em.checklist}</legend>
          {entries.map((entry, index) => (
            <div className={styles.page} key={entry.id}>
              <Field
                label={em.entry(index + 1)}
                required
                maxLength={200}
                value={entry.text}
                onChange={(e) =>
                  setEntries((rows) =>
                    rows.map((x) =>
                      x.id === entry.id ? { ...x, text: e.target.value } : x,
                    ),
                  )
                }
              />
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={entry.done}
                  onChange={(e) =>
                    setEntries((rows) =>
                      rows.map((x) =>
                        x.id === entry.id
                          ? { ...x, done: e.target.checked }
                          : x,
                      ),
                    )
                  }
                />
                {em.entryDone(index + 1)}
              </label>
              <Button
                type="button"
                onClick={() =>
                  setEntries((rows) => rows.filter((x) => x.id !== entry.id))
                }
              >
                {em.removeEntry(index + 1)}
              </Button>
            </div>
          ))}
          <Button
            type="button"
            disabled={entries.length >= 30}
            onClick={() =>
              setEntries((rows) => [
                ...rows,
                { id: crypto.randomUUID(), text: '', done: false },
              ])
            }
          >
            {em.addEntry}
          </Button>
        </fieldset>
      </SaveForm>
    </section>
  );
}
