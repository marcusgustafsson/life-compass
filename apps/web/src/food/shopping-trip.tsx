import { useDraftGuard } from '../weekly/draft-guard';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Button, Field, Select } from '@kompass/design-system';
import type { ShoppingCommand, ShoppingList } from '@kompass/contracts/food';
import { calendarPath, firstDate, lastDate } from '../calendar/dates';
import { em } from '../everyday/messages';
import { f } from './messages';
import { sm } from './shopping-messages';
import css from './shopping.module.css';

type Assignment = Omit<
  Extract<ShoppingCommand, { action: 'assign' }>,
  'requestId'
>;
type Props = Pick<ShoppingList, 'task' | 'assignees'> & {
  workspace: string;
  disabled: boolean;
  save: (value: Assignment) => Promise<boolean>;
};

export function ShoppingTrip({
  task,
  assignees,
  workspace,
  disabled,
  save,
}: Props) {
  const [draft, setDraft] = useState<Assignment>();
  const picker = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closed = task?.archived || task?.status === 'completed';
  const unavailable =
    !!task?.assigneeId && !assignees.some((a) => a.id === task.assigneeId);
  const stale = draft && draft.expectedVersion !== (task?.version ?? null);
  const missing = draft && !assignees.some((a) => a.id === draft.assigneeId);
  const start = () =>
    setDraft({
      action: 'assign',
      expectedVersion: task?.version ?? null,
      assigneeId: task
        ? (task.assigneeId ?? '')
        : assignees.length === 1
          ? assignees[0]!.id
          : '',
      plannedDate: task?.plannedDate ?? '',
    });
  const editing = !!draft && !closed;
  useDraftGuard(editing);
  const region = useRef<HTMLElement>(null);
  const returnFocus = useRef(false);
  if (closed && draft) setDraft(undefined);
  useEffect(() => {
    if (editing) {
      picker.current?.focus();
      returnFocus.current = true;
    } else if (returnFocus.current) {
      if (document.activeElement === document.body)
        (trigger.current ?? region.current)?.focus();
      returnFocus.current = false;
    }
  }, [editing, draft?.expectedVersion]);
  const tasks = '/workspaces/' + workspace + '/tasks';
  return (
    <section
      ref={region}
      tabIndex={-1}
      className={css.trip}
      aria-label={sm.trip}
    >
      <div className={css.progress}>
        <strong>{task?.title ?? sm.trip}</strong>
        {!closed && !editing && (
          <Button ref={trigger} disabled={disabled} onClick={start}>
            {task ? sm.editTrip : sm.planTrip}
          </Button>
        )}
      </div>
      {task && (
        <>
          <p>
            {task.assigneeName ?? em.noAssignee}
            {unavailable && ' · ' + em.former} ·{' '}
            {task.plannedDate ?? sm.unscheduled} ·{' '}
            {task.archived ? sm.archived : em.statuses[task.status]}
          </p>
          <div className={css.links}>
            {task.plannedDate &&
              !task.archived &&
              task.plannedDate >= firstDate &&
              task.plannedDate <= lastDate && (
                <Link to={calendarPath(workspace, task.plannedDate, 'day')}>
                  {sm.calendar}
                </Link>
              )}
            <Link to={tasks}>{em.tasks}</Link>
          </div>
        </>
      )}
      {editing && draft && (
        <form
          className={css.tripForm}
          onSubmit={async (e) => {
            e.preventDefault();
            if (!disabled && !stale && !missing && (await save(draft)))
              setDraft(undefined);
          }}
        >
          <p>{sm.tripHint}</p>
          <Select
            ref={picker}
            required
            disabled={disabled}
            label={sm.who}
            value={missing ? '' : draft.assigneeId}
            onChange={(e) => setDraft({ ...draft, assigneeId: e.target.value })}
          >
            <option value="">{sm.choose}</option>
            {assignees.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {assignees.some((a) => a.id !== m.id && a.name === m.name) &&
                  ' · ' + m.id}
              </option>
            ))}
          </Select>
          {missing && draft.assigneeId && <p role="alert">{sm.departed}</p>}
          <Field
            label={sm.date}
            type="date"
            min={firstDate}
            max={lastDate}
            value={draft.plannedDate}
            disabled={disabled}
            required
            onChange={(e) =>
              setDraft({ ...draft, plannedDate: e.target.value })
            }
          />
          {stale && (
            <>
              <p role="alert">{sm.updatedTrip}</p>
              <Button disabled={disabled} onClick={start}>
                {sm.latestTrip}
              </Button>
            </>
          )}
          <div className={css.links}>
            <Button
              type="submit"
              disabled={disabled || stale || missing || !draft.plannedDate}
            >
              {sm.saveTrip}
            </Button>
            <Button disabled={disabled} onClick={() => setDraft(undefined)}>
              {f.cancel}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
