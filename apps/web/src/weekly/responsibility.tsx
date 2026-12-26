import { useDraftGuard } from '../weekly/draft-guard';
import { useState } from 'react';
import { Button, Select } from '@kompass/design-system';
import type { Task } from '@kompass/contracts/everyday';
import { em } from '../everyday/messages';
import { styles } from '../planning/shared';
import { dateLabel } from '../calendar/dates';
import { gm } from './guide-messages';
import { wm } from './messages';
import css from './guide.module.css';

export type Assign = (task: Task, id: string | null) => Promise<void>;
export function Responsibility({
  task,
  members,
  save,
}: {
  task: Task;
  members: { id: string; name: string }[];
  save: Assign;
}) {
  const [draft, setDraft] = useState<{ version: number; id: string }>();
  const [state, setState] = useState<
    'idle' | 'pending' | 'failed' | { savedVersion: number }
  >('idle');
  const id = draft?.id ?? task.assigneeId ?? '';
  const former =
    task.assigneeId && !members.some((m) => m.id === task.assigneeId);
  const stale =
    !!draft &&
    (draft.version !== task.version ||
      (!!id && !members.some((m) => m.id === id)));
  const busy = state === 'pending';
  useDraftGuard(
    task.status !== 'completed' &&
      ((!!draft && id !== (task.assigneeId ?? '')) || busy),
  );
  const disabled = !draft || stale || busy || id === (task.assigneeId ?? '');
  return (
    <div className={styles.row}>
      <h3>{task.title}</h3>
      <p className={styles.meta}>
        {task.plannedDate && dateLabel(task.plannedDate)} ·{' '}
        {em.statuses[task.status]}
      </p>
      {task.status === 'completed' ? (
        <p>
          {task.assigneeName ?? em.noAssignee}
          {former && ' · ' + em.former}
        </p>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (disabled) return;
            setState('pending');
            try {
              await save(task, id || null);
              setDraft(undefined);
              setState({ savedVersion: task.version + 1 });
            } catch {
              setState('failed');
            }
          }}
        >
          <div className={css.assign}>
            <Select
              disabled={busy || stale}
              label={gm.owner(task.title)}
              value={id}
              onChange={(event) => {
                setDraft({ id: event.target.value, version: task.version });
                setState('idle');
              }}
            >
              <option value="">{em.noAssignee}</option>
              {former && (
                <option value={task.assigneeId!} disabled>
                  {task.assigneeName} · {em.former}
                </option>
              )}
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {members.some((x) => x.id !== m.id && x.name === m.name) &&
                    ' · ' + m.id.slice(0, 8)}
                </option>
              ))}
            </Select>
            <Button type="submit" disabled={disabled} aria-busy={busy}>
              {gm.assign}
            </Button>
          </div>
          {stale && !busy ? (
            <div role="alert">
              <p>{gm.stale}</p>
              <Button
                onClick={() => {
                  setDraft(undefined);
                  setState('idle');
                }}
              >
                {wm.reload}
              </Button>
            </div>
          ) : (
            state === 'failed' && <p role="alert">{wm.failed}</p>
          )}
          {typeof state === 'object' && task.version <= state.savedVersion && (
            <p role="status">{gm.assigned}</p>
          )}
        </form>
      )}
    </div>
  );
}
