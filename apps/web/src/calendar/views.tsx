import { SlotLabel } from './handoff-table';
import { rides } from './handoff-messages';
import { Chore } from './chore';
import { DinnerLink } from './dinner-link';
import { rm } from '../recurrence/messages';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import type {
  CalendarEvent,
  CalendarMode,
  CalendarView,
} from '@kompass/contracts/calendar';
import { em } from '../everyday/messages';
import { a } from '../planning/annual-messages';
import { cm } from './messages';
import { eventOnDay, dateLabel, calendarPath } from './dates';
import styles from './styles.module.css';
export function EventEntry({
  event,
  zone,
  edit,
}: {
  event: CalendarEvent;
  zone: string;
  edit: (event: CalendarEvent) => void;
}) {
  return (
    <li className={styles.entry} data-category={event.category}>
      <button
        className={styles.eventButton}
        aria-label={cm.edit(event.title)}
        onClick={() => edit(event)}
      >
        {event.title}
      </button>
      <p>
        {event.kind === 'all_day' ? (
          cm.allDay
        ) : (
          <>
            <time dateTime={event.startAt}>
              {event.display.localStart.replace('T', ' ')} UTC
              {event.display.startOffset}
            </time>{' '}
            –{' '}
            <time dateTime={event.endAt}>
              {event.display.localEnd.replace('T', ' ')} UTC
              {event.display.endOffset}
            </time>
          </>
        )}
      </p>
      <p>{cm.categories[event.category]}</p>
      {event.seriesId && (
        <Link
          to={
            '/workspaces/' +
            event.workspaceId +
            '/recurrence?series=' +
            event.seriesId
          }
        >
          {rm.seriesLink}
        </Link>
      )}
      {event.kind === 'timed' && event.timeZone !== zone && (
        <p>
          {cm.sourceZone}: {event.localStart.replace('T', ' ')} ·{' '}
          {event.timeZone}
        </p>
      )}
      {event.participants.length > 0 && (
        <p>
          {event.participants.map((person) => (
            <span
              className={styles.person}
              data-tone={person.id.charCodeAt(0) % 3}
              key={person.id}
            >
              {person.name}
            </span>
          ))}
        </p>
      )}
    </li>
  );
}
export function CalendarViews({
  data,
  mode,
  id,
  edit,
}: {
  data: CalendarView;
  mode: CalendarMode;
  id: string;
  edit: (event: CalendarEvent) => void;
}) {
  return (
    <ol className={styles.days} data-mode={mode}>
      {data.days.map((day, index) => {
        const ridesToday =
          data.handoffs?.filter((s) => s.date === day.date) ?? [];
        const dinner = data.dinners?.find((d) => d.date === day.date);
        const events = data.events.filter(
          (event) => !event.archived && eventOnDay(event, day),
        );
        const tasks = data.tasks.filter(
            (task) => task.plannedDate === day.date,
          ),
          milestones = data.milestones.filter((m) => m.targetDate === day.date);
        return (
          <li
            className={styles.day}
            key={day.date}
            style={
              index === 0 && mode === 'month'
                ? ({
                    '--start-column': String(
                      ((new Date(day.date + 'T00:00:00Z').getUTCDay() + 6) %
                        7) +
                        1,
                    ),
                  } as CSSProperties)
                : undefined
            }
          >
            <h2>
              <Link
                to={calendarPath(id, day.date, 'day')}
                aria-label={dateLabel(day.date)}
              >
                <span className={styles.shortDate}>
                  {Number(day.date.slice(8))}
                </span>
                <span className={styles.fullDate}>{dateLabel(day.date)}</span>
              </Link>
            </h2>
            <ul className={styles.entries}>
              {ridesToday.map((slot) => (
                <li className={styles.entry} key={slot.kind}>
                  <Link to={calendarPath(id, day.date, 'week')}>
                    {rides[slot.kind]}
                  </Link>
                  <p>
                    <SlotLabel slot={slot} members={data.assignees} />
                  </p>
                </li>
              ))}
              {dinner && (
                <li className={styles.entry}>
                  <DinnerLink id={id} dinner={dinner} />
                </li>
              )}
              {events.map((event) => (
                <EventEntry
                  key={event.id}
                  event={event}
                  zone={data.timeZone}
                  edit={edit}
                />
              ))}
              {tasks.map((task) => (
                <li className={styles.entry} key={'task-' + task.id}>
                  {task.seriesId ? (
                    <Chore task={task} />
                  ) : (
                    <>
                      <Link
                        to={
                          '/workspaces/' +
                          id +
                          '/tasks' +
                          (task.projectId ? '?project=' + task.projectId : '')
                        }
                        aria-label={cm.task(task.title)}
                      >
                        {task.title}
                      </Link>
                      <p>
                        {em.tasks} · {em.statuses[task.status]}
                      </p>
                    </>
                  )}
                </li>
              ))}
              {milestones.map((m) => (
                <li className={styles.entry} key={'milestone-' + m.id}>
                  <Link
                    to={
                      '/workspaces/' + id + '/year/' + m.targetDate.slice(0, 4)
                    }
                    aria-label={cm.milestone(m.title)}
                  >
                    {m.title}
                  </Link>
                  <p>
                    {cm.milestonesLabel} · {a.statuses[m.status]}
                  </p>
                </li>
              ))}
            </ul>
            {!ridesToday.length &&
              !dinner &&
              !events.length &&
              !tasks.length &&
              !milestones.length && <p className={styles.empty}>{cm.empty}</p>}
          </li>
        );
      })}
    </ol>
  );
}
