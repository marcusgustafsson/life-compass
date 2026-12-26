import { useHousehold } from './household';
import { useState } from 'react';
import { Button, Field, Select } from '@kompass/design-system';
import { addDays, dateLabel } from '../calendar/dates';
import { m, agendaCopy as w, names, directions } from './copy';
import {
  people,
  visible,
  needsReview,
  choices,
  type Choice,
  type Journal,
  type Area,
  type Person,
} from './model';
import { Avatar, Modal } from './shared';
import { Responses } from './reflection';
import { Icon } from '../ui/icon';
import css from './style.module.css';
export type Appointment = {
  id: string;
  title: string;
  day: number;
  time: string;
  who: Choice;
};
type Schedule = (entry: Appointment | null) => void;
export const demoAppointments: Appointment[] = [
  { id: 'food', title: 'Matinköp', day: 0, time: '17:00', who: 'marcus' },
  {
    id: 'sport',
    title: 'Fritidsaktiviteter',
    day: 2,
    time: '16:30',
    who: 'alex',
  },
  {
    id: 'family',
    title: 'Familjeaktiviteter',
    day: 5,
    time: '10:00',
    who: 'both',
  },
];
const days = Array.from({ length: 7 }, (_, i) =>
  dateLabel(addDays('2026-12-14', i)),
);
export function ScheduleEditor({
  draft,
  events,
  areas,
  close,
  save,
  remove,
}: {
  draft: Appointment | null;
  events: Appointment[];
  areas: Area[];
  close: () => void;
  save: (a: Appointment) => void;
  remove: (id: string) => void;
}) {
  const options = areas.filter(
    (a) => a.roles.do !== 'skip' && !events.some((e) => e.id === a.id),
  );
  const fromArea = (a: Area): Appointment => ({
    id: a.id,
    title: a.name,
    who: a.roles.do,
    time: '17:00',
    day: 0,
  });
  const [entry, set] = useState(
    () => draft ?? (options[0] ? fromArea(options[0]) : null),
  );
  const existing = events.some((e) => e.id === entry?.id);
  return (
    <Modal title={draft?.title ?? m.task} close={close}>
      {!entry ? (
        <p>{m.empty}</p>
      ) : (
        <form
          className={css.stack}
          onSubmit={(e) => {
            e.preventDefault();
            save(entry);
          }}
        >
          <p>
            {w.share} {m.newChoice}
          </p>
          {!draft && (
            <Select
              label={m.pickArea}
              value={entry.id}
              onChange={(e) =>
                set(fromArea(options.find((a) => a.id === e.target.value)!))
              }
            >
              {options.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          )}
          <Select
            label={m.day}
            value={entry.day}
            onChange={(e) => set({ ...entry, day: Number(e.target.value) })}
          >
            {days.map((day, i) => (
              <option value={i} key={i}>
                {day}
              </option>
            ))}
          </Select>
          <Field
            label={m.time}
            type="time"
            required
            value={entry.time}
            onChange={(e) => set({ ...entry, time: e.target.value })}
          />
          <Select
            label={m.who}
            value={entry.who}
            onChange={(e) => set({ ...entry, who: e.target.value as Choice })}
          >
            {choices
              .filter((x) => x !== 'skip')
              .map((c) => (
                <option key={c} value={c}>
                  {names[c]}
                </option>
              ))}
          </Select>
          <div className={css.actions}>
            <Button type="submit">{existing ? w.save : m.addEvent}</Button>
            <Button onClick={close}>{m.cancel}</Button>
            {existing && (
              <button
                type="button"
                className={css.link}
                onClick={() => remove(entry.id)}
              >
                {m.remove}
              </button>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
export function Planning({
  journal,
  events,
  book,
  areas,
}: {
  journal: Journal;
  events: Appointment[];
  book: Schedule;
  areas: Area[];
}) {
  const { label: personName } = useHousehold();
  const [review, setReview] = useState(false);
  const shared = people.map((person) => ({
    person,
    values: visible(journal[person]![3]),
  }));
  const linked = shared.flatMap((r) => (r.values.area ? [r.values.area] : []));
  const candidates = areas.filter((a) =>
    linked.length ? linked.includes(a.id) : events.some((e) => e.id === a.id),
  );
  return (
    <div className={css.stack}>
      <div>
        <h2>{m.weekIntro}</h2>
        <p>
          {w.current} · {m.sharedOnly}
        </p>
      </div>
      <div className={css.grid}>
        {shared.map(({ person, values }) => (
          <section key={person} className={css.card}>
            <h3 className={css.person}>
              <Avatar who={person} />
              {m.from} {personName(person)}
            </h3>
            <Responses areas={areas} values={values} />
          </section>
        ))}
      </div>
      {shared.some((r) => needsReview(r.values)) && (
        <section className={css.inset}>
          <p>{m.high}</p>
          <Button onClick={() => setReview(true)}>{m.reviewTasks}</Button>
        </section>
      )}
      {review && (
        <Modal title={m.reviewTasks} close={() => setReview(false)}>
          <p>{m.weekNote}</p>
          {candidates.map((a) => {
            const event = events.find((e) => e.id === a.id);
            return (
              <div className={css.inset} key={a.id}>
                <h3>{a.name}</h3>
                <span>
                  {m.who} {personName(event?.who ?? a.roles.do)}
                </span>
                {a.roles.do === 'skip' && !event ? (
                  <p>{m.noPlan}</p>
                ) : (
                  <Button
                    onClick={() => {
                      setReview(false);
                      book(
                        event ?? {
                          id: a.id,
                          title: a.name,
                          day: 0,
                          time: '17:00',
                          who: a.roles.do,
                        },
                      );
                    }}
                  >
                    {m.edit} {a.name}
                  </Button>
                )}
              </div>
            );
          })}
          {!candidates.length && (
            <Button
              onClick={() => {
                setReview(false);
                book(null);
              }}
            >
              {m.planArea}
            </Button>
          )}
        </Modal>
      )}
      <section className={css.card}>
        <div className={css.bar}>
          <div>
            <small>{w.next}</small>
            <h2>{m.calendar}</h2>
          </div>
          <Button onClick={() => book(null)}>{m.planArea}</Button>
        </div>
        <p>{m.weekNote}</p>
        {days.map((day, i) => (
          <div className={css.date} key={i}>
            <strong>{day}</strong>
            <div>
              {events
                .filter((e) => e.day === i)
                .sort((a, b) => a.time.localeCompare(b.time))
                .map((e) => (
                  <button
                    key={e.id}
                    className={css.tile}
                    onClick={() => book(e)}
                  >
                    <span>
                      <span className={css.sr}>{m.edit} </span>
                      {e.time} · {e.title}
                    </span>
                    <span className={css.person}>
                      <Avatar who={e.who} />
                      {personName(e.who)}
                    </span>
                    <Icon name="arrow" />
                  </button>
                ))}
              {!events.some((e) => e.day === i) && <small>—</small>}
            </div>
          </div>
        ))}
        <small>{w.planHelp}</small>
      </section>
    </div>
  );
}
export function Direction({
  areas,
  person,
  events,
  book,
  review,
}: {
  areas: Area[];
  person: Person;
  events: Appointment[];
  book: Schedule;
  review: (a: Area[]) => void;
}) {
  const { label: personName } = useHousehold();
  const [active, show] = useState<number>();
  return (
    <div className={css.stack}>
      <div>
        <h2>{m.direction}</h2>
        <p>{m.links}</p>
      </div>
      <div className={css.grid}>
        {directions.map(([label, title, text, ids, action], i) => {
          const own = i === 0 || i === 2 || i === 5;
          const id = 'step-' + i + (own ? person : '');
          const linked = areas.filter((a) => ids.some((x) => x === a.id));
          const event = events.find((e) => e.id === id);
          return (
            <section className={css.card} key={label}>
              <small>
                {label} · {own ? personName(person) : m.together}
              </small>
              <h3>{title}</h3>
              <p>{text}</p>
              <div className={css.actions}>
                <button
                  className={css.link}
                  aria-expanded={active === i}
                  onClick={() => show(active === i ? undefined : i)}
                >
                  {m.open} ({linked.length})
                </button>
                <Button
                  onClick={() =>
                    book(
                      event ?? {
                        id,
                        title: action,
                        day: 4,
                        time: '18:00',
                        who: own ? person : 'both',
                      },
                    )
                  }
                >
                  {event ? m.edit : m.protect} · {action}
                </Button>
              </div>
              {active === i && (
                <div className={css.inset}>
                  {linked.map((a) => (
                    <div key={a.id} className={css.bar}>
                      {a.name}
                      <span className={css.person}>
                        <Avatar who={a.roles.owner} />
                        {personName(a.roles.owner)}
                      </span>
                    </div>
                  ))}
                  <Button onClick={() => review(linked)}>{w.review}</Button>
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
