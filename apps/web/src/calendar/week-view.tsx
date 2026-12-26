import { Chore } from './chore';
import { DinnerLink } from './dinner-link';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { Link } from 'react-router';
import type {
  CalendarDay,
  CalendarView,
  CalendarEvent,
} from '@kompass/contracts/calendar';
import { calendarPath, dateLabel, eventOnDay } from './dates';
import {
  layout,
  regularDay,
  weekday,
  clock,
  weekNumber,
  rangeLabel,
  workspaceDateFormat,
} from './week';
import { cm, weekCopy as w } from './messages';
import { EventEntry } from './views';
import { PlanningPanel } from './panel';
import css from './week.module.css';

const hourHeight = 64;
function subscribe(callback: () => void) {
  const media = window.matchMedia('(min-width: 1050px)');
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
}
const isWide = () => window.matchMedia('(min-width: 1050px)').matches;
type Edit = (event: CalendarEvent) => void;

function project(data: CalendarView, day: CalendarDay) {
  const events = data.events.filter((e) => !e.archived && eventOnDay(e, day));
  const timed = events
    .filter((e) => e.kind === 'timed')
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  const allDay = events.filter((e) => e.kind === 'all_day');
  const dinners = data.dinners?.filter((d) => d.date === day.date) ?? [];
  const tasks = data.tasks.filter((t) => t.plannedDate === day.date);
  const milestones = data.milestones.filter((m) => m.targetDate === day.date);
  return {
    day,
    allDay,
    dinners,
    tasks,
    milestones,
    timed,
    blocks: layout(day, timed),
    count: dinners.length + events.length + tasks.length + milestones.length,
  };
}
type Projection = ReturnType<typeof project>;

function DateEntries({
  item,
  id,
  edit,
}: {
  item: Projection;
  id: string;
  edit: Edit;
}) {
  const [expanded, setExpanded] = useState(false);
  const root = '/workspaces/' + id;
  const entries = [
    ...item.dinners.map((d) => <DinnerLink key={d.date} dinner={d} id={id} />),
    ...item.allDay.map((e) => (
      <button
        key={e.id}
        data-tone={e.category}
        aria-label={cm.edit(e.title)}
        onClick={() => edit(e)}
        title={e.title}
      >
        {e.title}
      </button>
    )),
    ...item.tasks.map((t) =>
      t.seriesId ? (
        <Chore key={t.id} task={t} />
      ) : (
        <Link
          key={'t' + t.id}
          data-tone="task"
          aria-label={cm.task(t.title)}
          title={t.title}
          to={root + '/tasks' + (t.projectId ? '?project=' + t.projectId : '')}
        >
          <span aria-hidden="true">□ </span>
          {t.title}
        </Link>
      ),
    ),
    ...item.milestones.map((m) => (
      <Link
        key={'m' + m.id}
        data-tone="milestone"
        aria-label={cm.milestone(m.title)}
        title={m.title}
        to={root + '/year/' + m.targetDate.slice(0, 4)}
      >
        <span aria-hidden="true">◇ </span>
        {m.title}
      </Link>
    )),
  ];
  return (
    <div
      className={css.chips}
      role="group"
      aria-label={dateLabel(item.day.date)}
    >
      {expanded ? entries : entries.slice(0, 2)}
      {entries.length > 2 && (
        <button aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? w.less : w.showMore(entries.length - 2)}
        </button>
      )}
    </div>
  );
}

function Events({
  events,
  zone,
  edit,
}: {
  events: CalendarEvent[];
  zone: string;
  edit: Edit;
}) {
  return (
    <ul className={css.agenda}>
      {events.map((e) => (
        <EventEntry key={e.id} event={e} zone={zone} edit={edit} />
      ))}
    </ul>
  );
}
function Timeline({
  items,
  zone,
  edit,
  today,
}: {
  items: Projection[];
  zone: string;
  edit: Edit;
  today: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<string>();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const first = Math.min(
    420,
    ...items.flatMap((i) => i.blocks?.map((b) => b.start) ?? []),
  );
  const startDate = items[0]?.day.date;
  useEffect(() => {
    if (scroller.current)
      scroller.current.scrollTop = Math.max(
        0,
        Math.floor(first / 60) * hourHeight - 12,
      );
  }, [startDate, first]);
  const current = items.find((i) => i.day.date === today && i.blocks !== null);
  const elapsed = current
    ? (now - Date.parse(current.day.startAt)) / 60000
    : -1;
  const showNow = elapsed >= 0 && elapsed < 1440 && !!workspaceDateFormat(zone);
  return (
    <>
      {items.some((i) => i.blocks !== null) && (
        <div
          className={css.scroller}
          ref={scroller}
          tabIndex={0}
          role="group"
          aria-label={w.time}
        >
          <div className={css.track}>
            <div className={css.hours} aria-hidden="true">
              {Array.from({ length: 24 }, (_, n) => (
                <span key={n}>{clock(n * 60)}</span>
              ))}
            </div>
            {items.map(({ day, blocks }) => (
              <div
                key={day.date}
                role="group"
                aria-label={dateLabel(day.date)}
                className={css.column}
                data-today={today === day.date}
              >
                {blocks === null ? (
                  <a className={css.fallback} href={'#agenda-' + day.date}>
                    {regularDay(day) ? w.dense : w.irregular}
                  </a>
                ) : (
                  blocks.map(({ event, start, end, lane, width }) => {
                    const time = clock(start) + '–' + clock(end),
                      detail = [
                        event.title,
                        time,
                        cm.categories[event.category],
                        ...event.participants.map((p) => p.name),
                      ].join(' · ');
                    return (
                      <button
                        key={event.id}
                        data-tone={event.category}
                        className={css.block}
                        aria-label={cm.edit(event.title)}
                        aria-description={detail}
                        onFocus={() => setPreview(detail)}
                        onBlur={() => setPreview(undefined)}
                        onMouseEnter={() => setPreview(detail)}
                        onMouseLeave={() => setPreview(undefined)}
                        data-split={width > 1}
                        data-short={end - start < 50}
                        onClick={() => edit(event)}
                        style={{
                          top: (start * hourHeight) / 60,
                          height: ((end - start) * hourHeight) / 60 - 2,
                          left: 'calc(' + (lane * 100) / width + '% + 1px)',
                          width: 'calc(' + 100 / width + '% - 2px)',
                        }}
                      >
                        <strong>{event.title}</strong>
                        <span>
                          {clock(start)}
                          <span className={css.until}>–{clock(end)}</span>
                        </span>
                        {end - start >= 90 && (
                          <span>{cm.categories[event.category]}</span>
                        )}
                      </button>
                    );
                  })
                )}
                {showNow && today === day.date && (
                  <div
                    className={css.line}
                    style={{ top: (elapsed * hourHeight) / 60 }}
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {preview && <div className={css.preview}>{preview}</div>}
      <div className={css.legend}>
        <span>{zone}</span>
        {showNow && (
          <button
            aria-label={w.jump}
            onClick={() =>
              scroller.current?.scrollTo({
                top: Math.max(0, (elapsed * hourHeight) / 60 - 100),
              })
            }
          >
            {w.now} · {clock(Math.floor(elapsed))}
          </button>
        )}
        {Object.entries(cm.categories).map(([key, title]) => (
          <span data-tone={key} key={key}>
            {title}
          </span>
        ))}
      </div>
    </>
  );
}

export function Week({
  data,
  date,
  actor,
  id,
  edit,
  today,
}: {
  data: CalendarView;
  date: string;
  actor: string;
  id: string;
  edit: Edit;
  today: string;
}) {
  const wide = useSyncExternalStore(subscribe, isWide);
  const [choice, choose] = useState<boolean>();
  const open = choice ?? wide;
  const days = data.days.map((day) => project(data, day));
  const visible = wide ? days : days.filter((item) => item.day.date === date);
  const others = wide
    ? []
    : days.filter((item) => item.day.date !== date && item.count);
  const hasEntries = visible.some(
    (i) =>
      i.dinners.length + i.allDay.length + i.tasks.length + i.milestones.length,
  );
  const detailed = visible.filter((i) => i.count || i.blocks === null);
  return (
    <div className={css.week}>
      <header className={css.heading}>
        <div>
          <h2>{w.week(weekNumber(data.from))}</h2>
          <span>{rangeLabel(data.from, data.days.at(-1)!.date)}</span>
        </div>
        <button
          className={css.toggle}
          aria-expanded={open}
          onClick={() => choose(!open)}
        >
          <svg
            aria-hidden="true"
            width="17"
            height="17"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <rect x="1" y="2" width="18" height="16" rx="3" />
            <path d="M12 2v16" />
          </svg>
          {w.panel}
        </button>
      </header>
      <div className={css.layout} data-side={wide && open}>
        {open && <PlanningPanel actor={actor} id={id} data={data} />}
        <section
          className={css.board}
          aria-label={w.grid}
          style={
            {
              '--days': visible.length,
              '--hour': hourHeight + 'px',
            } as CSSProperties
          }
        >
          <nav className={css.dates} aria-label={w.days}>
            {wide && <span aria-hidden="true">{w.time}</span>}
            {days.map(({ day, count }) => (
              <Link
                key={day.date}
                aria-label={dateLabel(day.date)}
                aria-current={day.date === date ? 'date' : undefined}
                data-today={day.date === today}
                data-busy={count > 0}
                to={calendarPath(id, day.date, wide ? 'day' : 'week')}
              >
                <span>{weekday(day.date)}</span>
                <b>{Number(day.date.slice(8))}</b>
              </Link>
            ))}
          </nav>
          {hasEntries && (
            <div className={css.band}>
              <span>{cm.allDay}</span>
              {visible.map((item) => (
                <DateEntries
                  key={item.day.date}
                  item={item}
                  id={id}
                  edit={edit}
                />
              ))}
            </div>
          )}
          <Timeline
            key={data.from + (wide ? '' : date)}
            items={visible}
            edit={edit}
            zone={data.timeZone}
            today={today}
          />
          {!days.some((i) => i.count) && <p className={css.hint}>{cm.empty}</p>}
          {detailed.map((item) =>
            item.blocks === null ? (
              <section
                tabIndex={-1}
                key={item.day.date}
                id={'agenda-' + item.day.date}
                className={css.detail}
              >
                <h3>{dateLabel(item.day.date)}</h3>
                <p>{regularDay(item.day) ? w.dense : w.irregular}</p>
                <Events events={item.timed} edit={edit} zone={data.timeZone} />
              </section>
            ) : null,
          )}
          {detailed.some((i) => i.allDay.length || i.blocks?.length) && (
            <details className={css.detail}>
              <summary>{w.agenda}</summary>
              {detailed.map((i) =>
                i.allDay.length || i.blocks?.length ? (
                  <div key={i.day.date}>
                    <h3>{dateLabel(i.day.date)}</h3>
                    <Events
                      events={[...i.allDay, ...(i.blocks ? i.timed : [])]}
                      edit={edit}
                      zone={data.timeZone}
                    />
                  </div>
                ) : null,
              )}
            </details>
          )}
          {others.length > 0 && (
            <section className={css.detail}>
              <h3>{w.rest}</h3>
              {others.map((i) => (
                <div key={i.day.date} className={css.other}>
                  <Link to={calendarPath(id, i.day.date, 'week')}>
                    {dateLabel(i.day.date)}
                  </Link>
                  <DateEntries item={i} id={id} edit={edit} />
                  {i.timed.map((e) => (
                    <button
                      key={e.id}
                      aria-label={cm.edit(e.title)}
                      onClick={() => edit(e)}
                    >
                      {regularDay(i.day)
                        ? (e.display.localStart.slice(0, 10) === i.day.date
                            ? e.display.localStart.slice(11)
                            : '00:00') +
                          '–' +
                          (e.display.localEnd.slice(0, 10) === i.day.date
                            ? e.display.localEnd.slice(11)
                            : '24:00')
                        : e.display.localStart.replace('T', ' ') +
                          ' UTC' +
                          e.display.startOffset +
                          ' – ' +
                          e.display.localEnd.replace('T', ' ') +
                          ' UTC' +
                          e.display.endOffset}{' '}
                      · {e.title}
                    </button>
                  ))}
                </div>
              ))}
            </section>
          )}
        </section>
      </div>
    </div>
  );
}
