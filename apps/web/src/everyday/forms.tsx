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
// Keep draft selections stable across permission/option revalidation. A newly
// unavailable link must be explicitly replaced or cleared; saved historical
// links can remain unchanged under the server's existing-link rule.
function DraftLink({
  name,
  label,
  empty,
  options,
  saved,
  initial,
}: {
  name: string;
  label: string;
  empty: string;
  options: { id: string; name: string }[];
  saved?: { id: string; name: string } | undefined;
  initial?: string | undefined;
}) {
  const [selected, setSelected] = useState(() => {
    const option = saved ?? options.find((x) => x.id === initial);
    return option ?? { id: '', name: '' };
  });
  const available = options.some((x) => x.id === selected.id);
  const unavailable = !!selected.id && !available && selected.id !== saved?.id;
  return (
    <Select
      label={label}
      name={name}
      value={selected.id}
      aria-invalid={unavailable || undefined}
      {...(unavailable ? { hint: em.unavailableChoice } : {})}
      ref={(element) => {
        element?.setCustomValidity(unavailable ? em.unavailableChoice : '');
      }}
      onChange={(event) => {
        const id = event.target.value;
        setSelected(
          options.find((x) => x.id === id) ??
            (saved?.id === id ? saved : { id: '', name: '' }),
        );
      }}
    >
      <option value="">{empty}</option>
      {selected.id && !available && (
        <option value={selected.id}>
          {selected.name} · {unavailable ? em.unavailableLabel : em.historical}
        </option>
      )}
      {options.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </Select>
  );
}
function Links({
  item,
  data,
  goalId,
}: {
  item: {
    areaId?: string | null;
    goalId?: string | null;
    assigneeId?: string | null;
    assigneeName?: string | null;
  } | null;
  data: EverydayView;
  goalId?: string | undefined;
}) {
  return (
    <>
      <DraftLink
        label={em.area}
        name="areaId"
        empty={em.noArea}
        options={data.areas
          .filter((x) => x.kind === 'area' && !x.archived)
          .map((x) => ({ id: x.id, name: x.title }))}
        saved={
          item?.areaId
            ? {
                id: item.areaId,
                name:
                  data.areas.find((x) => x.id === item.areaId)?.title ??
                  em.area,
              }
            : undefined
        }
      />
      <DraftLink
        label={em.goal}
        name="goalId"
        empty={em.noGoal}
        initial={goalId}
        options={data.goals
          .filter((x) => !x.archived)
          .map((x) => ({ id: x.id, name: x.title }))}
        saved={
          item?.goalId
            ? {
                id: item.goalId,
                name:
                  data.goals.find((x) => x.id === item.goalId)?.title ??
                  em.goal,
              }
            : undefined
        }
      />
      <DraftLink
        label={em.assignee}
        name="assigneeId"
        empty={em.noAssignee}
        options={data.assignees}
        saved={
          item?.assigneeId
            ? { id: item.assigneeId, name: item.assigneeName ?? em.former }
            : undefined
        }
      />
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
            purpose: value(d, 'purpose'),
            nextStep: value(d, 'nextStep'),
            notes: value(d, 'notes'),
            decisions: value(d, 'decisions'),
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
          label={em.purpose}
          name="purpose"
          maxLength={4000}
          defaultValue={project?.purpose ?? ''}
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
        <Textarea
          label={em.nextStep}
          name="nextStep"
          maxLength={4000}
          defaultValue={project?.nextStep ?? ''}
        />
        <details>
          <summary>{em.context}</summary>
          <Textarea
            label={em.notes}
            name="notes"
            maxLength={4000}
            defaultValue={project?.notes ?? ''}
          />
          <Textarea
            label={em.decisions}
            name="decisions"
            maxLength={4000}
            defaultValue={project?.decisions ?? ''}
          />
        </details>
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
  const hasChildren = data.tasks.some((t) => t.parentId === task?.id);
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
        <Links item={task} data={data} goalId={draft.goalId} />
        <DraftLink
          label={em.project}
          name="projectId"
          empty={em.noProject}
          initial={draft.projectId}
          options={data.projects
            .filter((x) => !x.archived)
            .map((x) => ({ id: x.id, name: x.title }))}
          saved={
            task?.projectId
              ? {
                  id: task.projectId,
                  name:
                    data.projects.find((x) => x.id === task.projectId)?.title ??
                    em.project,
                }
              : undefined
          }
        />
        <DraftLink
          label={em.milestone}
          name="milestoneId"
          empty={em.noMilestone}
          options={data.milestones
            .filter((x) => !x.archived)
            .map((x) => ({ id: x.id, name: x.title + ' · ' + x.targetDate }))}
          saved={
            task?.milestoneId
              ? {
                  id: task.milestoneId,
                  name:
                    data.milestones.find((x) => x.id === task.milestoneId)
                      ?.title ?? em.milestone,
                }
              : undefined
          }
        />
        <DraftLink
          label={em.parent}
          name="parentId"
          empty={em.noParent}
          initial={draft.parentId}
          options={
            hasChildren
              ? []
              : data.tasks
                  .filter(
                    (x) => !x.parentId && x.id !== task?.id && !x.archived,
                  )
                  .map((x) => ({ id: x.id, name: x.title }))
          }
          saved={
            task?.parentId
              ? {
                  id: task.parentId,
                  name:
                    data.tasks.find((x) => x.id === task.parentId)?.title ??
                    em.parent,
                }
              : undefined
          }
        />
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
