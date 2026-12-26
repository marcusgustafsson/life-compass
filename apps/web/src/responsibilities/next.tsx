import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Select } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import type { HouseholdView } from '@kompass/contracts/responsibilities';
import { calendarView, eventSchema } from '@kompass/contracts/calendar';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { ReadError } from '../planning/shared';
import { EventForm } from '../calendar/forms';
import { calendarPath, addDays, dateLabel } from '../calendar/dates';
import { m, directions, agendaCopy } from './copy';
import { Responses } from './reflection';
import { useHousehold } from './household';
import { visible, needsReview, type Area } from './model';
import css from './style.module.css';

type Props = {
  id: string;
  data: HouseholdView;
  review: (selection: Area[]) => void;
};
export function HouseholdPlanning({
  id,
  data,
  session,
  review,
}: Props & { session: Session }) {
  const { label } = useHousehold();
  const { areas } = data.board;
  const [params] = useSearchParams();
  const next = addDays(data.week, 7);
  const [week, choose] = useState(next);
  const [selected, pick] = useState(params.get('area') ?? '');
  const [booking, set] = useState<Area>();
  const [done, notify] = useState(false);
  const actor = session.user!.id;
  const client = useQueryClient();
  const root = '/api/workspaces/' + id + '/calendar';
  const range = { from: week, to: addDays(week, 7) };
  const query = useQuery({
    queryKey: ['calendar', actor, id, range.from, range.to],
    queryFn: ({ signal }) =>
      api(
        root + '/view?' + new URLSearchParams(range),
        calendarView,
        undefined,
        signal,
      ),
    retry: false,
  });
  const shared = data.received.filter((r) => r.week === data.week);
  const own = data.own.find((row) => row.week === data.week);
  if (own?.shared.length)
    shared.unshift({ author: actor, week: data.week, values: visible(own) });
  const linked = areas.filter((a) =>
    shared.some((row) => row.values.area === a.id),
  );
  const options = areas.filter((a) => a.roles.do !== 'skip');
  const area =
    options.find((a) => a.id === selected) ??
    options.find((a) => linked.includes(a)) ??
    options[0];
  const schedule = query.data;
  return (
    <div className={css.stack}>
      <section className={css.card}>
        <h2>{m.weekIntro}</h2>
        {shared.map((row) => (
          <div className={css.inset} key={row.author}>
            <h3>
              {m.from} {label(row.author)}
            </h3>
            <Responses values={row.values} areas={areas} />
          </div>
        ))}
        {!shared.length && <p>{m.hidden}</p>}
        {shared.some((r) => needsReview(r.values)) && <p>{m.high}</p>}
        <div className={css.actions}>
          <Button onClick={() => review(linked.length ? linked : areas)}>
            {m.reviewTasks}
          </Button>
          <Link to={'/workspaces/' + id + '/week/' + week}>{m.openWeek}</Link>
        </div>
      </section>
      <section className={css.card}>
        <div className={css.bar}>
          <h2>{m.calendar}</h2>
          <Select
            label={m.period}
            value={week}
            disabled={!!booking}
            onChange={(e) => {
              choose(e.target.value);
              notify(false);
            }}
          >
            {[data.week, next].map((w) => (
              <option key={w} value={w}>
                {dateLabel(w)} – {dateLabel(addDays(w, 6))}
              </option>
            ))}
          </Select>
        </div>
        {query.error ? (
          <ReadError error={query.error} retry={() => void query.refetch()} />
        ) : !schedule ? (
          <Loading />
        ) : (
          <>
            {schedule.events
              .filter((e) => !e.archived)
              .map((e) => (
                <div className={css.bar} key={e.id}>
                  <strong>{e.title}</strong>
                  <span>
                    {e.kind === 'all_day'
                      ? dateLabel(e.startDate)
                      : e.display.localStart.replace('T', ' ')}{' '}
                    {e.participants.map((p) => p.name).join(', ')}
                  </span>
                </div>
              ))}
            <Link to={calendarPath(id, week, 'week')}>{m.openCalendar}</Link>
            {done && <p role="status">{m.eventSaved}</p>}
            {booking ? (
              <>
                <p>{m.occasion}</p>
                <EventForm
                  event={null}
                  data={schedule}
                  date={week}
                  suggestion={{
                    title: booking.name,
                    assignee: booking.roles.do,
                  }}
                  cancel={() => set(undefined)}
                  reload={async () => {
                    await query.refetch();
                  }}
                  save={async (input) => {
                    await api(root + '/events', eventSchema, {
                      method: 'POST',
                      csrf: session.csrfToken,
                      body: input,
                    });
                    set(undefined);
                    notify(true);
                    await Promise.all(
                      ['calendar', 'weekly', 'overview'].map((key) =>
                        client.invalidateQueries({ queryKey: [key, actor] }),
                      ),
                    );
                  }}
                />
              </>
            ) : area ? (
              <>
                <p>{agendaCopy.planHelp}</p>
                <Select
                  label={m.pickArea}
                  value={area.id}
                  onChange={(e) => pick(e.target.value)}
                >
                  {options.map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
                <div className={css.bar}>
                  <span>
                    {m.who} {label(area.roles.do)}
                  </span>
                  <Button
                    onClick={() => {
                      set(area);
                      notify(false);
                    }}
                  >
                    {m.planArea}
                  </Button>
                </div>
              </>
            ) : (
              <p>{m.noPlan}</p>
            )}
          </>
        )}
      </section>
    </div>
  );
}

export function DirectionLinks({
  id,
  personal,
  data,
  review,
}: Props & { personal: string }) {
  const base = '/workspaces/' + id + '/';
  const year = data.week.slice(0, 4);
  const destinations = [
    base + 'wheel',
    base + 'compass',
    '/workspaces/' + personal + '/goals',
    base + 'goals',
    base + 'year/' + year,
    base + 'week',
    base + 'relationship',
    base + 'family',
  ];
  return (
    <div className={css.stack}>
      <h2>{m.direction}</h2>
      <p>{m.directionHint}</p>
      <div className={css.grid}>
        {directions.map(([label, , , ids], i) => {
          const rows = data.board.areas.filter((a) =>
            ids.some((k) => k === a.id),
          );
          const first = rows.find((a) => a.roles.do !== 'skip');
          return (
            <section className={css.card} key={label}>
              <h3>
                <Link to={destinations[i]!}>{label}</Link>
              </h3>
              <p>{rows.map((a) => a.name).join(' · ')}</p>
              <div className={css.actions}>
                <Button onClick={() => review(rows)}>
                  {agendaCopy.review}
                </Button>
                {first && (
                  <Link
                    to={base + 'responsibilities?tab=plan&area=' + first.id}
                  >
                    {m.protect}
                  </Link>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
