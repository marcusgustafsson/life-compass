import '../surface-focus.css';
import { useState, useRef } from 'react';
import { Button } from '@kompass/design-system';
import { Icon } from '../ui/icon';
import { sv } from '../messages/sv';
import {
  initial,
  applyChanges,
  people,
  type Area,
  type Person,
  type Journal,
} from './model';
import { Areas, Editor } from './areas';
import { Balance } from './balance';
import { Reflection } from './reflection';
import { Guide, Summary, type Review, type Proposal } from './review';
import {
  Planning,
  Direction,
  ScheduleEditor,
  demoAppointments,
  type Appointment,
} from './planning';
import { Modal, Avatar } from './shared';
import { m, names, tabs, type Tab } from './copy';
import css from './style.module.css';
const navIcons = {
  areas: 'tasks',
  balance: 'wheel',
  journal: 'heart',
  plan: 'calendar',
  direction: 'compass',
} as const;
type Overlay =
  | { type: 'editor'; area: Area | null }
  | { type: 'reset' | 'last' }
  | { type: 'review'; selection: Area[]; draft: Review | null }
  | { type: 'book'; event: Appointment | null };
export function Prototype() {
  const [version, set] = useState(0);
  return <Household key={version} reset={() => set(version + 1)} />;
}
function Household({ reset }: { reset: () => void }) {
  const [seed] = useState(initial);
  const [areas, update] = useState(seed.areas);
  const [person, as] = useState<Person>('alex');
  const [journal, record] = useState<Journal>(seed.journal);
  const [tab, go] = useState<Tab>('areas');
  const [events, plan] = useState(demoAppointments);
  const [notice, notify] = useState('');
  const [paused, pause] = useState<Review | null>(null);
  const [last, store] = useState<Proposal[]>([]);
  const [overlay, open] = useState<Overlay>();
  const main = useRef<HTMLElement>(null);
  function close() {
    open(undefined);
  }
  function navigate(next: Tab) {
    notify('');
    go(next);
    main.current?.scrollIntoView({ block: 'start' });
  }
  function review(selection: Area[]) {
    open({ type: 'review', selection, draft: paused });
  }
  function edit(area: Area | null) {
    open({ type: 'editor', area });
  }
  function book(event: Appointment | null) {
    open({ type: 'book', event });
  }
  function saveEvents(next: Appointment[]) {
    plan(next);
    close();
    navigate('plan');
    notify(m.eventSaved);
  }
  return (
    <div className={css.container}>
      <header className={css.header}>
        <div className={css.brand}>
          <img src="/samtid.svg" alt="" width="32" height="32" />
          {sv.brand}
        </div>
        <span className={css.pill}>{m.prototype}</span>
        <div className={css.actions}>
          <label className={css.picker}>
            <Avatar who={person} />
            <span>{m.as}</span>
            <select
              aria-label={m.as}
              value={person}
              onChange={(e) => {
                as(e.target.value as Person);
                notify('');
              }}
            >
              {people.map((p) => (
                <option value={p} key={p}>
                  {names[p]}
                </option>
              ))}
            </select>
          </label>
          <button
            className={css.icon}
            onClick={() => open({ type: 'reset' })}
            aria-label={m.reset}
            title={m.reset}
          >
            <Icon name="repeat" />
          </button>
        </div>
      </header>
      <section className={css.hero}>
        <small>
          <Icon name="people" />
          {m.household}
        </small>
        <h1>{m.title}</h1>
        <p>{m.intro}</p>
      </section>
      <main ref={main}>
        <nav className={css.nav} aria-label={m.title}>
          {(Object.keys(tabs) as Tab[]).map((key) => (
            <button
              key={key}
              aria-current={tab === key ? 'page' : undefined}
              onClick={() => navigate(key)}
            >
              <Icon name={navIcons[key]} />
              {tabs[key]}
            </button>
          ))}
        </nav>
        <p className={css.disclaimer}>
          <Icon name="info" />
          {m.disclaimer}
        </p>
        {notice && <p role="status">{notice}</p>}
        {(paused || last.length > 0) && (
          <div className={css.actions}>
            {paused && <Button onClick={() => review([])}>{m.resume}</Button>}
            {!!last.length && (
              <button
                className={css.link}
                onClick={() => open({ type: 'last' })}
              >
                {m.last}
              </button>
            )}
          </div>
        )}
        <div key={person}>
          {tab === 'areas' && (
            <Areas areas={areas} edit={edit} review={review} />
          )}
          {tab === 'balance' && (
            <Balance
              areas={areas}
              past={seed.past}
              journal={journal}
              person={person}
              edit={edit}
            />
          )}
          {tab === 'journal' && (
            <Reflection
              areas={areas}
              person={person}
              journal={journal}
              save={(index, entry) =>
                record({
                  ...journal,
                  [person]: journal[person]!.map((a, i) =>
                    i === index ? entry : a,
                  ),
                })
              }
              plan={() => navigate('plan')}
            />
          )}
          {tab === 'plan' && (
            <Planning
              journal={journal}
              events={events}
              areas={areas}
              book={book}
            />
          )}
          {tab === 'direction' && (
            <Direction
              areas={areas}
              person={person}
              events={events}
              book={book}
              review={review}
            />
          )}
        </div>
      </main>
      {overlay?.type === 'editor' && (
        <Editor
          areas={areas}
          current={overlay.area}
          close={close}
          save={(a) => {
            update(applyChanges(areas, [a]));
            close();
            notify(m.changed);
          }}
        />
      )}
      {overlay?.type === 'book' && (
        <ScheduleEditor
          draft={overlay.event}
          events={events}
          areas={areas}
          close={close}
          remove={(id) => saveEvents(events.filter((e) => e.id !== id))}
          save={(entry) =>
            saveEvents([...events.filter((e) => e.id !== entry.id), entry])
          }
        />
      )}
      {overlay?.type === 'review' && (
        <Guide
          areas={areas}
          selection={overlay.selection}
          draft={overlay.draft}
          close={() => {
            pause(null);
            close();
          }}
          pause={(value) => {
            pause(value);
            close();
          }}
          confirm={(steps) => {
            const next = steps.map((s) => {
              const roles = s.future ?? s.today;
              return {
                ...s.source,
                roles,
                minutes: roles.do === 'skip' ? null : s.source.minutes,
              };
            });
            update(applyChanges(areas, next));
            store(steps);
            pause(null);
            close();
            notify(m.reviewed);
          }}
        />
      )}
      {overlay?.type === 'last' && (
        <Modal title={m.last} close={close}>
          <Summary steps={last} />
        </Modal>
      )}
      {overlay?.type === 'reset' && (
        <Modal title={m.resetTitle} close={close}>
          <p>{m.resetNote}</p>
          <div className={css.actions}>
            <Button onClick={reset}>{m.reset}</Button>
            <Button onClick={close}>{m.cancel}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
