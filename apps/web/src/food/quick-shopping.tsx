import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import type {
  FoodDashboard,
  ShoppingCommand,
  Grocery,
} from '@kompass/contracts/food';
import { ApiError } from '../account/api';
import { dateLabel } from '../calendar/dates';
import { em } from '../everyday/messages';
import { GroceryForm } from './grocery-form';
import { f } from './messages';
import { sm } from './shopping-messages';
import { dm } from './dashboard-messages';
import css from './shopping.module.css';

type Props = {
  input?: React.RefObject<HTMLInputElement | null>;
  shopping: FoodDashboard['shopping'];
  href: string;
  save: (change: ShoppingCommand, signal: AbortSignal) => Promise<void>;
};
export function QuickShopping({ shopping, href, save, input }: Props) {
  const { remaining, total, items, assignee, former, plannedDate } = shopping;
  const [pending, setPending] = useState<ShoppingCommand>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [offline, setOffline] = useState(!navigator.onLine);
  const request = useRef<AbortController | null>(null);
  const retry = useRef<{ item: Grocery; requestId: string } | null>(null);
  const checklist = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    window.addEventListener('offline', sync);
    window.addEventListener('online', sync);
    return () => {
      request.current?.abort();
      window.removeEventListener('offline', sync);
      window.removeEventListener('online', sync);
    };
  }, []);
  async function submit(change: ShoppingCommand) {
    if (request.current || offline) return false;
    const control = new AbortController();
    request.current = control;
    setPending(change);
    setError('');
    setNotice('');
    try {
      await save(change, control.signal);
      if (control.signal.aborted) return false;
      if (change.action === 'add') retry.current = null;
      setNotice(sm.saved);
      return true;
    } catch (e) {
      if (!control.signal.aborted)
        setError(
          e instanceof ApiError && e.status === 409 ? sm.conflict : sm.failed,
        );
      return false;
    } finally {
      request.current = null;
      setPending(undefined);
      if (change.action === 'mark')
        requestAnimationFrame(() => {
          if (document.activeElement !== document.body) return;
          const list = checklist.current;
          (
            list?.querySelectorAll('input')[
              Math.max(
                0,
                items.findIndex((i) => i.id === change.id),
              )
            ] ??
            list?.querySelector('input') ??
            list
          )?.focus();
        });
    }
  }
  const disabled = !!pending || offline;
  return (
    <section className={css.panel}>
      <div className={css.progress}>
        <h3>{sm.title}</h3>
        <span aria-live="polite">{sm.remaining(remaining)}</span>
      </div>
      <progress
        aria-label={sm.progress}
        max={total || 1}
        value={total - remaining}
      />
      {(assignee || plannedDate) && (
        <p>
          {assignee ?? em.noAssignee}
          {former && ' · ' + em.former}
          {plannedDate && ' · ' + dateLabel(plannedDate)}
        </p>
      )}
      <GroceryForm
        input={input}
        disabled={disabled}
        cancel={() => {}}
        save={(item) => {
          if (
            !retry.current ||
            JSON.stringify(retry.current.item) !== JSON.stringify(item)
          )
            retry.current = { item, requestId: crypto.randomUUID() };
          return submit({ action: 'add', ...retry.current });
        }}
      />
      {offline && <p role="status">{sm.offline}</p>}
      {error && <p role="alert">{error}</p>}
      {notice && (
        <p role="status" className={css.notice}>
          {notice}
        </p>
      )}
      {!remaining && <p>{total ? sm.allDone : sm.empty}</p>}
      <ul
        ref={checklist}
        className={css.items}
        tabIndex={-1}
        aria-label={sm.title}
      >
        {items.map((row) => (
          <li key={row.id} className={css.row}>
            <label>
              <input
                type="checkbox"
                disabled={disabled}
                checked={
                  pending?.action === 'mark' &&
                  pending.id === row.id &&
                  pending.expected === row.revision
                }
                onChange={() =>
                  void submit({
                    action: 'mark',
                    id: row.id,
                    expected: row.revision,
                    status: 'purchased',
                    requestId: crypto.randomUUID(),
                  })
                }
              />
              <span>{row.name}</span>{' '}
              {row.unit && (
                <strong>
                  {row.amount} {f.units[row.unit]}
                </strong>
              )}
            </label>
          </li>
        ))}
      </ul>
      <Link to={href}>{dm.shopping}</Link>
    </section>
  );
}
