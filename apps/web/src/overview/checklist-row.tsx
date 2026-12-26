import { Icon } from '../ui/icon';
import { useId, useState } from 'react';
import { Button, Field, Textarea, Select } from '@kompass/design-system';
import {
  priority,
  type Task,
  type TaskInput,
} from '@kompass/contracts/everyday';
import { ApiError } from '../account/api';
import { SaveForm, styles, useEditor } from '../planning/shared';
import { em } from '../everyday/messages';
import { list as l } from './checklist-messages';
import css from './checklist.module.css';

function shortDate(date: string, today: string) {
  return new Intl.DateTimeFormat('sv-SE', {
    day: 'numeric',
    month: 'short',
    ...(date.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(date));
}
type Patch = Partial<TaskInput>;
type Props = {
  task: Task;
  asOf: string;
  personal: boolean;
  source: string | undefined;
  reopen: Task['status'];
  save: (task: Task, changes: Patch) => Promise<void>;
  reload: () => Promise<void>;
};
export function ChecklistRow({
  task: t,
  asOf,
  personal,
  source,
  reopen,
  save,
  reload,
}: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<Patch>();
  const [failure, setFailure] = useState<{
    version: number;
    message: string;
  }>();
  const editor = useEditor<Task>();
  const id = useId();
  const done = (pending?.status ?? t.status) === 'completed';
  const entries = pending?.checklist ?? t.checklist;
  const blocked = !!pending || !!editor.value;
  const late = t.dueDate && t.dueDate < asOf && !done;
  const info = [
    t.dueDate
      ? t.dueDate === asOf
        ? l.dueToday
        : (late ? l.late : l.due) + ' ' + shortDate(t.dueDate, asOf)
      : !source && t.plannedDate
        ? t.plannedDate === asOf
          ? l.today
          : l.planned + ' ' + shortDate(t.plannedDate, asOf)
        : null,
    t.priority === 'high' ? l.priority : null,
    personal ? null : t.assigneeName,
    entries.length
      ? l.parts(entries.filter((e) => e.done).length, entries.length)
      : null,
  ].filter(Boolean);
  async function change(patch: Patch) {
    if (blocked) return;
    setFailure(undefined);
    setPending(patch);
    try {
      await save(t, patch);
    } catch (error) {
      setFailure({
        version: t.version,
        message:
          error instanceof ApiError && error.status === 409
            ? l.changed
            : l.failed,
      });
    } finally {
      setPending(undefined);
    }
  }
  const edit = editor.value;
  return (
    <li className={css.row} aria-busy={!!pending}>
      <div className={css.main}>
        <label className={css.task}>
          <input
            type="checkbox"
            checked={done}
            aria-disabled={blocked}
            aria-label={t.title}
            aria-describedby={source ? id + '-source' : undefined}
            onChange={(e) =>
              void change({ status: e.target.checked ? 'completed' : reopen })
            }
          />
          <span>
            <span className={done ? css.done : undefined}>{t.title}</span>
            {!!info.length && (
              <span className={css.meta}>
                {late && <span className={css.sr}>{em.overdue} </span>}
                {info.join(' · ')}
              </span>
            )}
          </span>
        </label>
        {source && (
          <span id={id + '-source'} className={css.source}>
            <Icon name={personal ? 'lock' : 'people'} />
            {source}
          </span>
        )}
        <button
          className={css.chevron}
          type="button"
          aria-label={l.details(t.title)}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          disabled={!!edit}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
          >
            <path d="m4 7 6 6 6-6" />
          </svg>
        </button>
      </div>
      {failure?.version === t.version && (
        <div role="alert">
          {failure.message}{' '}
          <Button
            onClick={async () => {
              await reload();
              setFailure(undefined);
            }}
          >
            {em.reload}
          </Button>
        </div>
      )}
      <div id={id} hidden={!open}>
        <div className={css.details}>
          {edit ? (
            <SaveForm
              key={edit.version}
              label={em.saveTask}
              secondary={
                <Button onClick={() => editor.open(undefined)}>
                  {em.cancel}
                </Button>
              }
              reload={async () => {
                await reload();
                editor.finish();
              }}
              action={async (form) => {
                const value = (key: string) => String(form.get(key) ?? '');
                await save(edit, {
                  title: value('title'),
                  description: value('description'),
                  dueDate: value('dueDate') || null,
                  plannedDate: value('plannedDate') || null,
                  priority: value('priority') as Task['priority'],
                });
                editor.finish();
              }}
            >
              <Field
                label={em.taskTitle}
                name="title"
                defaultValue={edit.title}
                required
                maxLength={80}
              />
              <Textarea
                label={em.description}
                name="description"
                rows={3}
                defaultValue={edit.description}
                maxLength={4000}
              />
              <div className={css.dates}>
                <Field
                  label={em.plannedDate}
                  type="date"
                  name="plannedDate"
                  defaultValue={edit.plannedDate ?? ''}
                />
                <Field
                  label={em.dueDate}
                  type="date"
                  name="dueDate"
                  defaultValue={edit.dueDate ?? ''}
                />
                <Select
                  label={em.priority}
                  name="priority"
                  defaultValue={edit.priority}
                >
                  {priority.options.map((p) => (
                    <option key={p} value={p}>
                      {em.priorities[p]}
                    </option>
                  ))}
                </Select>
              </div>
            </SaveForm>
          ) : (
            <>
              <p className={css.meta}>
                {[
                  em.statuses[t.status],
                  em.priorities[t.priority],
                  t.plannedDate && em.plannedDate + ' ' + t.plannedDate,
                  t.dueDate && em.dueDate + ' ' + t.dueDate,
                  t.assigneeName && em.assignee + ' ' + t.assigneeName,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {t.description && <p className={css.note}>{t.description}</p>}
              {!!entries.length && (
                <fieldset className={css.parts}>
                  <legend>{em.checklist}</legend>
                  {entries.map((item) => (
                    <label key={item.id} className={styles.check}>
                      <input
                        type="checkbox"
                        aria-disabled={blocked}
                        checked={item.done}
                        onChange={(e) =>
                          void change({
                            checklist: t.checklist.map((x) =>
                              x.id === item.id
                                ? { ...x, done: e.target.checked }
                                : x,
                            ),
                          })
                        }
                      />
                      <span className={item.done ? css.done : undefined}>
                        {item.text}
                      </span>
                    </label>
                  ))}
                </fieldset>
              )}
              <Button disabled={blocked} onClick={() => editor.open(t)}>
                {em.editTask}
              </Button>
            </>
          )}
        </div>
      </div>
    </li>
  );
}
