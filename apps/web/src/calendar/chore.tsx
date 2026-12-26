import { createContext, useContext, useState } from 'react';
import { Link } from 'react-router';
import type { Task } from '@kompass/contracts/everyday';
import { cm } from './messages';
import { rm } from '../recurrence/messages';
import css from './styles.module.css';

export const ChoreAction = createContext<
  ((task: Task) => Promise<void>) | null
>(null);
export function Chore({ task }: { task: Task }) {
  const toggle = useContext(ChoreAction);
  const [pending, setPending] = useState(false),
    [failed, setFailed] = useState(false);
  const root = '/workspaces/' + task.workspaceId;
  const owner = task.assigneeName ?? rm.unassigned;
  return (
    <div data-tone="task" className={css.chore}>
      <div className={css.checkRow}>
        <input
          type="checkbox"
          checked={task.status === 'completed'}
          disabled={pending || !toggle}
          aria-label={[task.title, owner, task.plannedDate].join(' · ')}
          onChange={async () => {
            if (!toggle || pending) return;
            setPending(true);
            setFailed(false);
            try {
              await toggle(task);
            } catch {
              setFailed(true);
            } finally {
              setPending(false);
            }
          }}
        />
        <Link
          aria-label={cm.task(task.title)}
          to={
            root +
            '/tasks' +
            (task.projectId ? '?project=' + task.projectId : '')
          }
        >
          {task.title}
        </Link>
      </div>
      <div className={css.owner}>
        <span>{owner}</span>
        <Link
          aria-label={rm.seriesLink + ' · ' + task.title}
          to={root + '/recurrence?series=' + task.seriesId}
        >
          {rm.seriesLink}
        </Link>
      </div>
      {failed && <span role="alert">{rm.checkFailed}</span>}
    </div>
  );
}
