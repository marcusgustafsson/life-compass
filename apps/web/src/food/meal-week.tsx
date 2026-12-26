import { useDraftGuard } from '../weekly/draft-guard';
import { gm } from '../weekly/guide-messages';
import { PageHeading } from '../page-help';
import { Shopping } from './shopping';
import { sm } from './shopping-messages';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  mealWeek,
  recipeList,
  type Meal,
  type MealCommand,
} from '@kompass/contracts/food';
import { calendarView, type CalendarEvent } from '@kompass/contracts/calendar';
import { weeklyContext, weekDate, weekRange } from '@kompass/contracts/weekly';
import { api } from '../account/api';
import { accessDenied, Revalidation } from '../account/revalidation';
import { Loading } from '../account/shared';
import { WorkspaceFrame, ReadError, styles } from '../planning/shared';
import {
  addDays,
  dateLabel,
  eventOnDay,
  calendarPath,
} from '../calendar/dates';
import { accessChanged } from '../account/privacy';
import { regularDay, weekNumber } from '../calendar/week';
import { wm } from '../weekly/messages';
import { Cooking } from './cooking';
import { MealEditor, type Draft } from './meal-editor';
import { requirements } from './portions';
import { f } from './messages';
import { mm } from './meal-messages';
import css from './meal.module.css';

const read = {
  retry: false,
  networkMode: 'always',
  refetchOnReconnect: 'always',
  gcTime: 0,
} as const;
const path = (id: string) => '/workspaces/' + id + '/food';
export function MealsPage({
  session,
  shopping = false,
}: {
  session: Session;
  shopping?: boolean;
}) {
  return (
    <WorkspaceFrame session={session}>
      {(id) => (
        <Start
          key={id}
          id={id.toLowerCase()}
          session={session}
          shopping={shopping}
        />
      )}
    </WorkspaceFrame>
  );
}
type Context = { id: string; session: Session };
function Start({ id, session, shopping }: Context & { shopping: boolean }) {
  const { week } = useParams();
  const location = useLocation();
  const clock = useQuery({
    ...read,
    queryKey: ['weekly-context', session.user!.id, id],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' + id + '/weekly/context',
        weeklyContext,
        undefined,
        signal,
      ),
  });
  useEffect(() => {
    if (accessDenied(clock.error))
      window.dispatchEvent(new Event(accessChanged));
  }, [clock.error]);
  const fallback = clock.error ? (
    <ReadError error={clock.error} retry={() => void clock.refetch()} />
  ) : undefined;
  if (!clock.data) return fallback ?? <Loading />;
  const current = clock.data.currentWeek;
  const weekPath = path(id) + (shopping ? '/shopping/' : '/week/');
  if (!week && clock.isFetching) return <Loading />;
  return (
    <Revalidation
      pending={clock.isFetching}
      error={clock.error}
      fallback={fallback}
    >
      {!week ? (
        <Navigate replace to={weekPath + current} state={location.state} />
      ) : weekDate.safeParse(week).success ? (
        shopping ? (
          <Shopping
            key={week}
            week={week}
            id={id}
            session={session}
            navigation={
              <WeekNavigation
                week={week}
                current={current}
                weekPath={weekPath}
                chosen={location.state?.recipe}
              />
            }
          />
        ) : (
          <Menu
            key={week}
            week={week}
            current={current}
            today={clock.data.asOf}
            id={id}
            session={session}
          />
        )
      ) : (
        <>
          <p role="alert">{wm.invalidWeek}</p>
          <Link to={weekPath + current}>{wm.current}</Link>
        </>
      )}
    </Revalidation>
  );
}
const label = (meal: Meal) =>
  meal.snapshot?.title ??
  (meal.kind === 'text'
    ? meal.title
    : [mm[meal.kind], meal.title].filter(Boolean).join(' · '));
function EventLine({
  event,
  date,
  transition,
}: {
  event: CalendarEvent;
  date: string;
  transition: boolean;
}) {
  if (event.kind === 'all_day')
    return (
      <li>
        <span>{mm.allDay}</span> <span>{event.title}</span>
      </li>
    );
  const { display } = event;
  const local =
    display.localStart.slice(0, 10) === date
      ? display.localStart.slice(11, 16) +
        (transition ? ' UTC' + display.startOffset : '')
      : mm.continues;
  return (
    <li>
      <span>{local}</span> <span>{event.title}</span>
      {event.timeZone !== display.timeZone && (
        <small>{mm.sourceZone(event.timeZone)}</small>
      )}
    </li>
  );
}
function byStart(a: CalendarEvent, b: CalendarEvent) {
  if (a.kind === 'all_day')
    return b.kind === 'all_day' ? a.title.localeCompare(b.title, 'sv') : -1;
  if (b.kind === 'all_day') return 1;
  return Date.parse(a.startAt) - Date.parse(b.startAt);
}
export function Menu({
  embedded = false,
  id,
  session,
  week,
  current,
  today,
}: Context & {
  week: string;
  current: string;
  today: string;
  embedded?: boolean;
}) {
  const root = '/api' + path(id),
    actor = session.user!.id;
  const client = useQueryClient();
  const { state } = useLocation();
  const [chosen, choose] = useState<string | undefined>(
    embedded ? undefined : state?.recipe,
  );
  const weekPath = path(id) + '/week/';
  const { toExclusive } = weekRange(week);
  const key = ['meal-week', actor, id, week];
  const url = root + '/weeks/' + week;
  const plan = useQuery({
    ...read,
    queryKey: key,
    queryFn: ({ signal }) => api(url, mealWeek, undefined, signal),
  });
  const collection = useQuery({
    ...read,
    queryKey: ['food', actor, id, false, ''],
    queryFn: ({ signal }) =>
      api(root + '/recipes', recipeList, undefined, signal),
  });
  const schedule = useQuery({
    ...read,
    queryKey: ['meal-calendar', actor, id, week],
    queryFn: ({ signal }) =>
      api(
        '/api/workspaces/' +
          id +
          '/calendar/view?from=' +
          week +
          '&to=' +
          toExclusive,
        calendarView,
        undefined,
        signal,
      ),
  });
  const [draft, edit] = useState<Draft>();
  useDraftGuard(!!draft);
  const [cooking, cook] = useState<string>();
  const [notice, setNotice] = useState('');
  const request = useRef<AbortController | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const pending = plan.isFetching || collection.isFetching;
  const error =
    [plan.error, collection.error, schedule.error].find(accessDenied) ??
    plan.error ??
    collection.error;
  useEffect(() => {
    if (accessDenied(error)) window.dispatchEvent(new Event(accessChanged));
  }, [error]);
  const fallback = error ? (
    <ReadError
      error={error}
      retry={() => {
        void plan.refetch();
        void collection.refetch();
      }}
    />
  ) : undefined;
  useEffect(() => {
    if (!draft && !pending && trigger.current) {
      trigger.current.focus();
      trigger.current = null;
    }
  }, [draft, pending]);
  if (!plan.data || !collection.data) return fallback ?? <Loading />;
  const { meals, recent } = plan.data;
  const recipes = collection.data.items;
  const preferred = recipes.find((r) => r.id === chosen);

  async function save(change: MealCommand) {
    const control = new AbortController();
    request.current = control;
    const result = await api(
      url,
      mealWeek,
      { method: 'POST', csrf: session.csrfToken, body: change },
      control.signal,
    );
    await client.cancelQueries({ queryKey: key });
    control.signal.throwIfAborted();
    client.setQueryData(key, result);
    edit(undefined);
    choose(undefined);
    setNotice('target' in change ? mm.targetSaved(change.target) : mm.saved);
  }
  return (
    <Revalidation pending={pending} error={error} fallback={fallback}>
      {!embedded && (
        <>
          <header className={css.header}>
            <div>
              <PageHeading>{mm.title}</PageHeading>
              <p className={styles.meta}>
                {id === session.user!.personalWorkspaceId
                  ? mm.private
                  : mm.shared}
              </p>
            </div>
            <div className={styles.actions}>
              <Link to={path(id) + '/shopping/' + week}>{sm.title}</Link>
              <Link to={path(id)}>{mm.recipes}</Link>
            </div>
          </header>
          <WeekNavigation
            week={week}
            current={current}
            chosen={chosen}
            weekPath={weekPath}
          />
        </>
      )}
      {embedded && (
        <PreviousDinners
          session={session}
          id={id}
          week={week}
          meals={meals}
          reload={() => plan.refetch({ throwOnError: true })}
        />
      )}
      {preferred && <p>{mm.choose(preferred.title)}</p>}
      {notice && <p role="status">{notice}</p>}
      {schedule.error ? (
        <div role="alert">
          {mm.calendarError}{' '}
          <Button onClick={() => void schedule.refetch()}>{mm.retry}</Button>
        </div>
      ) : (
        schedule.isFetching && <Loading />
      )}
      <div className={css.layout}>
        <div className={css.days}>
          {Array.from({ length: 7 }, (_, i) => {
            const date = addDays(week, i);
            const meal = meals.find((m) => m.date === date);
            const day =
              !schedule.error && !schedule.isFetching
                ? schedule.data?.days.find((d) => d.date === date)
                : undefined;
            const events = day
              ? schedule
                  .data!.events.filter((e) => !e.archived && eventOnDay(e, day))
                  .sort(byStart)
              : [];
            const latest = recipes.find((r) => r.id === meal?.recipeId);
            const selected = draft?.date === date;
            const title = dateLabel(date);
            return (
              <article
                aria-label={title}
                key={date}
                data-today={today === date}
                className={css.day}
              >
                <div className={css.main}>
                  <div>
                    <h2>
                      <Link to={calendarPath(id, date, 'day')}>{title}</Link>
                    </h2>
                    {today === date && (
                      <strong className={css.today}>{mm.today}</strong>
                    )}
                    {events.length > 0 && (
                      <ul className={css.events}>
                        {events.map((e) => (
                          <EventLine
                            transition={!!day && !regularDay(day)}
                            event={e}
                            date={date}
                            key={e.id}
                          />
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    {meal ? (
                      <>
                        <strong className={css.name}>{label(meal)}</strong>
                        <span className={styles.meta}>
                          {f.portions(meal.servings)}
                          {meal.snapshot &&
                            ' · ' +
                              f.minutes(
                                meal.snapshot.prep + meal.snapshot.cook,
                              )}
                        </span>
                        {meal.snapshot &&
                          latest?.version !== meal.recipeVersion && (
                            <small>{latest ? mm.newer : mm.archived}</small>
                          )}
                      </>
                    ) : (
                      <span className={styles.meta}>{mm.open}</span>
                    )}
                  </div>
                  <div className={css.actions}>
                    <Button
                      hidden={!!draft}
                      onClick={(e) => {
                        trigger.current = e.currentTarget;
                        cook(undefined);
                        setNotice('');
                        edit({ date, meal, recipes, preferred, recent });
                      }}
                    >
                      {meal ? mm.edit : mm.plan}
                    </Button>
                    {meal?.snapshot && !draft && (
                      <button
                        className={css.link}
                        aria-expanded={cooking === date}
                        onClick={() =>
                          cook(cooking === date ? undefined : date)
                        }
                      >
                        {cooking === date ? mm.close : mm.cook}
                      </button>
                    )}
                  </div>
                </div>
                {selected && (
                  <MealEditor
                    draft={draft}
                    cancel={() => edit(undefined)}
                    save={save}
                    reload={async () => {
                      await Promise.all([
                        plan.refetch({ throwOnError: true }),
                        collection.refetch({ throwOnError: true }),
                      ]);
                      edit((old) => (old === draft ? undefined : old));
                    }}
                  />
                )}
                {meal?.snapshot && cooking === date && (
                  <div className={css.cooking}>
                    <Cooking
                      key={meal.revision}
                      recipe={meal.snapshot}
                      initialServings={meal.servings}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
        <aside className={css.summary}>
          <div className={css.progress}>
            <strong>{mm.planned(meals.length)}</strong>
            <span>{mm.free(7 - meals.length)}</span>
          </div>
          <div className={css.track} aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              <span
                key={i}
                data-filled={meals.some((m) => m.date === addDays(week, i))}
              />
            ))}
          </div>
          <Totals meals={meals} />
          <Link
            className={styles.link}
            to={'/workspaces/' + id + '/week/' + week}
          >
            {wm.title}
          </Link>
        </aside>
      </div>
    </Revalidation>
  );
}
function Totals({ meals }: { meals: Meal[] }) {
  const rows = requirements(meals);
  return (
    <>
      <h2>{mm.summary}</h2>
      <p className={styles.meta}>{rows.length ? mm.help : mm.hint}</p>
      {rows.map((r, i) => (
        <details className={css.total} key={i}>
          <summary>
            <span>{r.name}</span>{' '}
            <strong>
              {r.unit ? r.amount + ' ' + f.units[r.unit] : f.toTaste}
            </strong>
          </summary>
          <ul>
            {r.sources.map((s) => (
              <li key={s.date + '-' + s.line}>
                {dateLabel(s.date)} · {s.title} · {s.name} {s.amount}{' '}
                {s.unit && f.units[s.unit]}
              </li>
            ))}
          </ul>
        </details>
      ))}
    </>
  );
}

function WeekNavigation({
  week,
  current,
  weekPath,
  chosen,
}: {
  week: string;
  current: string;
  weekPath: string;
  chosen: string | undefined;
}) {
  const { lastDate } = weekRange(week);
  const neighbor = (delta: number) => addDays(week, delta);
  const period = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).formatRange(new Date(week), new Date(lastDate));
  return (
    <nav className={css.week} aria-label={wm.navigation}>
      <div>
        <strong>{mm.week(weekNumber(week))}</strong>
        <span>{period}</span>
      </div>
      <div>
        {weekDate.safeParse(neighbor(-7)).success && (
          <Link
            aria-label={wm.previous}
            to={weekPath + neighbor(-7)}
            state={{ recipe: chosen }}
          >
            ‹
          </Link>
        )}
        <Link to={weekPath + current} state={{ recipe: chosen }}>
          {wm.current}
        </Link>
        {weekDate.safeParse(neighbor(7)).success && (
          <Link
            aria-label={wm.next}
            to={weekPath + neighbor(7)}
            state={{ recipe: chosen }}
          >
            ›
          </Link>
        )}
      </div>
    </nav>
  );
}

function PreviousDinners({
  session,
  id,
  week,
  meals,
  reload,
}: Context & { week: string; meals: Meal[]; reload: () => Promise<unknown> }) {
  const prior = addDays(week, -7),
    url = '/api' + path(id) + '/weeks/' + prior;
  const valid = weekDate.safeParse(prior).success;
  const query = useQuery({
    ...read,
    queryKey: ['meal-week', session.user!.id, id, prior],
    queryFn: ({ signal }) => api(url, mealWeek, undefined, signal),
    enabled: valid,
  });
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  useDraftGuard(busy);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  if (!valid) return null;
  if (query.error)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <Loading />;
  const available = query.data.meals.filter(
    (m) => !meals.some((row) => row.date === addDays(m.date, 7)),
  );
  if (!available.length && !error) return null;
  return (
    <section className={css.summary}>
      <h3>{gm.priorMeals}</h3>
      {available.map((m) => (
        <div key={m.date} className={css.header}>
          <span>
            {label(m)} · {f.portions(m.servings)}
          </span>
          <Button
            disabled={busy}
            onClick={async () => {
              const control = new AbortController();
              controller.current = control;
              setBusy(true);
              setError(false);
              try {
                await api(
                  url,
                  mealWeek,
                  {
                    method: 'POST',
                    csrf: session.csrfToken,
                    body: {
                      action: 'copy',
                      date: m.date,
                      expected: m.revision,
                      target: addDays(m.date, 7),
                    },
                  },
                  control.signal,
                );
                await reload();
              } catch {
                setError(true);
                await Promise.allSettled([query.refetch(), reload()]);
              } finally {
                setBusy(false);
              }
            }}
          >
            {gm.reuse(dateLabel(m.date))}
          </Button>
        </div>
      ))}
      {error && <p role="alert">{gm.copyError}</p>}
    </section>
  );
}
