import {
  type Ref,
  useImperativeHandle,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router';
import { addDays, calendarPath, dateLabel } from '../calendar/dates';
import { cm } from '../calendar/messages';
import { Icon } from '../ui/icon';
import { b } from './board-messages';
import type { Board } from './board-data';
import css from './week-board.module.css';

type Entry = Board['events'][number];

function timeLabel({ time }: Entry, date: string) {
  if (!time) return b.allDay;
  const start = time.start.slice(11, 16),
    end = time.end.slice(11, 16);
  if (time.start.slice(0, 10) < date)
    return time.end.startsWith(date) ? b.until(end) : b.continues;
  return time.end.startsWith(date) ? start + '–' + end : b.from(start);
}

function Events({
  entries,
  date,
  zone,
}: {
  entries: Entry[];
  date: string;
  zone: string;
}) {
  return (
    <ul className={css.events}>
      {entries.map((e) => (
        <li key={e.id}>
          <span>{timeLabel(e, date)}</span>
          <div>
            <Link to={calendarPath(e.source.id, date, 'day')}>{e.title}</Link>
            <small>
              {e.source.label}
              {e.time && e.source.zone !== zone ? ' · ' + e.source.zone : ''}
            </small>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Agenda({
  week,
  primary,
  ref,
}: {
  week: Board;
  primary: string;
  ref: Ref<{ showWeek: () => void }>;
}) {
  const [date, setDate] = useState(week.asOf);
  const [mode, setMode] = useState<'day' | 'week'>('day');
  const group = useId();
  const weekRadio = useRef<HTMLInputElement>(null);
  useImperativeHandle(
    ref,
    () => ({
      showWeek() {
        setMode('week');
        weekRadio.current?.focus({ preventScroll: true });
        weekRadio.current?.scrollIntoView({ block: 'start' });
      },
    }),
    [],
  );
  const dayButton = useRef<HTMLButtonElement>(null);
  const jump = useRef(false);
  useLayoutEffect(() => {
    if (jump.current) {
      dayButton.current?.focus();
      jump.current = false;
    }
  }, [mode]);
  const days = b.days.map((label, i) => {
    const day = addDays(week.currentWeek, i);
    const entries = week.events
      .filter((e) => e.days.includes(day))
      .sort((a, b) => (a.time?.start ?? '').localeCompare(b.time?.start ?? ''));
    const tasks = week.tasks.filter(
      (t) =>
        t.plannedDate === day &&
        !t.archived &&
        t.status !== 'paused' &&
        t.status !== 'completed',
    );
    return { day, label, entries, tasks };
  });
  return (
    <section className={css.panel} aria-label={b.agenda}>
      <div className={css.row}>
        <h2 className={css.agendaTitle}>
          <Icon name="calendar" />
          {b.agenda}
        </h2>
        <fieldset className={css.switcher}>
          <legend className={css.sr}>{cm.view}</legend>
          {(['day', 'week'] as const).map((value) => (
            <label key={value}>
              <input
                type="radio"
                ref={value === 'week' ? weekRadio : null}
                name={group}
                value={value}
                checked={mode === value}
                onChange={() => setMode(value)}
              />
              <span>{cm.views[value]}</span>
            </label>
          ))}
        </fieldset>
      </div>
      {mode === 'day' && (
        <div className={css.days}>
          {days.map(({ day, label, entries }) => (
            <button
              key={day}
              type="button"
              ref={day === date ? dayButton : null}
              aria-pressed={day === date}
              aria-current={day === week.asOf ? 'date' : undefined}
              onClick={() => setDate(day)}
            >
              {label} <strong>{Number(day.slice(-2))}</strong>
              <span aria-hidden="true" data-event={entries.length > 0} />
              <span className={css.sr}>
                {b.dates(dateLabel(day), entries.length)}
              </span>
            </button>
          ))}
        </div>
      )}
      <div aria-live={mode === 'day' ? 'polite' : 'off'}>
        {days
          .filter((d) => mode === 'week' || d.day === date)
          .map(({ day, entries, tasks }) => (
            <div key={day} className={css.day}>
              {mode === 'day' ? (
                <p className={css.date}>{dateLabel(day)}</p>
              ) : (
                <h3>
                  <button
                    type="button"
                    aria-current={day === week.asOf ? 'date' : undefined}
                    onClick={() => {
                      jump.current = true;
                      setDate(day);
                      setMode('day');
                    }}
                  >
                    <span className={css.date}>{dateLabel(day)}</span>{' '}
                    {day === week.asOf && (
                      <span className={css.badge}>{cm.today}</span>
                    )}
                    <Icon name="arrow" />
                  </button>
                </h3>
              )}
              {entries.length > 0 ? (
                <Events entries={entries} date={day} zone={week.timeZone} />
              ) : (
                <p>{mode === 'day' ? b.empty : b.noEvents}</p>
              )}
              {mode === 'week' && tasks.length > 0 && (
                <details className={css.agendaTasks}>
                  <summary>{b.remaining(tasks.length)}</summary>
                  {tasks.map((task) => (
                    <Link
                      key={task.id}
                      to={calendarPath(task.workspaceId, day, 'day')}
                    >
                      {task.title} ·{' '}
                      {
                        week.sources.find((s) => s.id === task.workspaceId)
                          ?.label
                      }
                    </Link>
                  ))}
                </details>
              )}
            </div>
          ))}
      </div>
      {week.sources.length === 1 ? (
        <Link to={calendarPath(primary, date, mode)}>{b.openCalendar}</Link>
      ) : (
        <details className={css.calendars}>
          <summary>{b.openCalendar}</summary>
          {week.sources.map((source) => (
            <Link key={source.id} to={calendarPath(source.id, date, mode)}>
              {source.label}
            </Link>
          ))}
        </details>
      )}
    </section>
  );
}
