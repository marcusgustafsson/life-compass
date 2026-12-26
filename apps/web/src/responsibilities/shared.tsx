import { useHousehold } from './household';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from '../ui/icon';
import { m, labels } from './copy';
import { roles, divided, type Choice, type Area } from './model';
import css from './style.module.css';
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const { pending, error, reload } = useHousehold();
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={css.modal}
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) close();
      }}
    >
      <div inert={pending} className={css.stack}>
        <div className={css.bar}>
          <h2>{title}</h2>
          <button className={css.icon} onClick={close} aria-label={m.close}>
            ×
          </button>
        </div>
        {children}
      </div>
      {pending && <p role="status">{m.pending}</p>}
      {error && (
        <div role="alert">
          <p>{error}</p>
          {reload && (
            <button className={css.link} onClick={reload}>
              {m.reload}
            </button>
          )}
        </div>
      )}
    </dialog>
  );
}
export function Avatar({ who }: { who: Choice }) {
  const { label, tone, ids } = useHousehold();
  return (
    <span className={css.avatar} data-who={tone(who)} aria-hidden>
      {ids.includes(who) ? (
        label(who).slice(0, 1).toLocaleUpperCase('sv')
      ) : who === 'both' ? (
        <Icon name="people" />
      ) : who === 'rotate' ? (
        <Icon name="repeat" />
      ) : who === 'later' ? (
        '?'
      ) : (
        '–'
      )}
    </span>
  );
}
export function RoleSummary({ area }: { area: Area }) {
  const { label } = useHousehold();
  const r = area.roles;
  return (
    <div className={css.roles}>
      {(divided(r) ? roles : (['owner'] as const)).map((key) => (
        <span key={key}>
          <small>{divided(r) ? labels[key] : m.one}</small>
          <span className={css.person}>
            <Avatar who={r[key]} />
            {label(r[key])}
          </span>
        </span>
      ))}
    </div>
  );
}
export const duration = (minutes: number) =>
  [
    minutes >= 60 ? Math.floor(minutes / 60) + ' ' + m.hour : '',
    minutes % 60 || !minutes ? (minutes % 60) + ' ' + m.min : '',
  ]
    .filter(Boolean)
    .join(' ');
export const count = (n: number) => n + ' ' + (n === 1 ? m.area : m.areas);
