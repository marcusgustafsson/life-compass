import {
  useEffect,
  useRef,
  useState,
  useImperativeHandle,
  type Ref,
} from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Select } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import {
  foodDashboard,
  mealWeek,
  recipeList,
  shoppingList,
  type FoodDashboard,
  type MealCommand,
} from '@kompass/contracts/food';
import { api, ApiError } from '../account/api';
import { accessDenied, Revalidation } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { Loading } from '../account/shared';
import { ReadError } from '../planning/shared';
import { addDays, dateLabel } from '../calendar/dates';
import { Icon } from '../ui/icon';
import { Cooking } from './cooking';
import { MealEditor } from './meal-editor';
import { QuickShopping } from './quick-shopping';
import { f } from './messages';
import { mm, mealTitle } from './meal-messages';
import { dm } from './dashboard-messages';
import mealCss from './meal.module.css';
import shoppingCss from './shopping.module.css';
import css from './dashboard.module.css';

type Choice = { id: string; kind: 'personal' | 'group'; label: string };
export type FoodShortcuts = (id: string, action: 'dinner' | 'grocery') => void;
type Shortcut = { id: string; action: 'dinner' | 'grocery' };
type Scope = {
  session: Session;
  id: string;
  shortcut: Shortcut | undefined;
  handled: () => void;
};
type Week = Scope & { data: FoodDashboard; refresh: () => Promise<unknown> };
type Selection = { date: string; revision: string | undefined; cook: boolean };
const read = {
  retry: false,
  networkMode: 'always',
  refetchOnReconnect: 'always',
  gcTime: 0,
} as const;
const path = (id: string) => '/workspaces/' + id + '/food';
function useCheckAccess(error: unknown) {
  useEffect(() => {
    if (accessDenied(error)) window.dispatchEvent(new Event(accessChanged));
  }, [error]);
}

export function FoodOverview({
  session,
  choices,
  ref,
}: {
  ref?: Ref<FoodShortcuts>;
  session: Session;
  choices: Choice[];
}) {
  const [chosen, choose] = useState('');
  const [shortcut, request] = useState<Shortcut>();
  useImperativeHandle(
    ref,
    () => (id, action) => {
      if (!choices.some((w) => w.id === id)) return;
      choose(id);
      request({ id, action });
    },
    [choices],
  );
  const groups = choices.filter((w) => w.kind === 'group');
  const multiple = groups.length > 1;
  const workspace =
    choices.find((w) => w.id === chosen) ??
    (multiple ? undefined : (groups[0] ?? choices[0]));
  return (
    <section aria-label={f.title} className={css.food}>
      <div className={css.header}>
        <h2>
          <Icon name="food" />
          {f.title}
        </h2>
        {choices.length > 1 ? (
          <Select
            label={dm.scope}
            value={workspace?.id ?? ''}
            onChange={(event) => {
              request(undefined);
              choose(event.target.value);
            }}
          >
            {multiple && <option value="">{dm.choose}</option>}
            {choices.map((w) => (
              <option key={w.id} value={w.id}>
                {w.label}
              </option>
            ))}
          </Select>
        ) : (
          workspace && (
            <span className={css.scope}>
              <Icon name={workspace.kind === 'personal' ? 'lock' : 'people'} />
              {workspace.label}
            </span>
          )
        )}
      </div>
      {workspace && (
        <Dashboard
          key={session.user!.id + workspace.id}
          session={session}
          id={workspace.id}
          shortcut={shortcut?.id === workspace.id ? shortcut : undefined}
          handled={() => request(undefined)}
        />
      )}
    </section>
  );
}

function Dashboard({ session, id, shortcut, handled }: Scope) {
  const query = useQuery({
    ...read,
    queryKey: ['food-dashboard', session.user!.id, id],
    queryFn: ({ signal }) =>
      api('/api' + path(id) + '/dashboard', foodDashboard, undefined, signal),
    refetchInterval: 8000,
  });
  useCheckAccess(query.error);
  const fallback = query.error ? (
    <ReadError error={query.error} retry={() => void query.refetch()} />
  ) : undefined;
  if (!query.data) return fallback ?? <Loading />;
  return (
    <Revalidation pending={false} error={query.error} fallback={fallback}>
      <WeekPanel
        key={query.data.week}
        shortcut={shortcut}
        handled={handled}
        id={id}
        session={session}
        data={query.data}
        refresh={() => query.refetch()}
      />
    </Revalidation>
  );
}
function WeekPanel(props: Week) {
  const { id, session, data, refresh } = props;
  const { week, today, meals, shopping } = data;
  const dinner = meals.find((m) => m.date === today);
  const [selection, select] = useState<Selection>();
  const [notice, announce] = useState('');
  const trigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!selection && trigger.current) {
      trigger.current.focus();
      trigger.current = null;
    }
  }, [selection]);
  function open(button: HTMLElement, date: string, cook = false) {
    trigger.current = button;
    announce('');
    select({
      date,
      revision: meals.find((m) => m.date === date)?.revision,
      cook,
    });
  }
  const dinnerButton = useRef<HTMLButtonElement>(null);
  const groceryInput = useRef<HTMLInputElement>(null);
  const { shortcut, handled } = props;
  useEffect(() => {
    if (!shortcut) return;
    handled();
    if (shortcut.action === 'grocery') groceryInput.current?.focus();
    else if (!selection) dinnerButton.current?.click();
    else
      dinnerButton.current
        ?.closest('section')
        ?.querySelector<HTMLElement>('select, input, button:not([hidden])')
        ?.focus();
  }, [shortcut, handled, selection]);
  const shoppingPath = path(id) + '/shopping/' + week;
  return (
    <div className={css.grid}>
      <section className={shoppingCss.panel}>
        <div hidden={!!selection}>
          <div className={css.meals}>
            <h3>{dm.today}</h3>
            <strong className={css.title}>
              {dinner ? mealTitle(dinner) : mm.open}
            </strong>
            {dinner && (
              <p className={css.meta}>
                {[
                  f.portions(dinner.servings),
                  dinner.prep && f.prepTime + ' ' + f.minutes(dinner.prep),
                  dinner.cook && f.cookTime + ' ' + f.minutes(dinner.cook),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
            <div className={css.actions}>
              {dinner?.kind === 'recipe' && (
                <Button onClick={(e) => open(e.currentTarget, today, true)}>
                  {dm.recipe}
                </Button>
              )}
              <Button
                ref={dinnerButton}
                onClick={(e) => open(e.currentTarget, today)}
              >
                {dinner ? mm.edit : mm.plan}
              </Button>
            </div>
            {notice && <p role="status">{notice}</p>}
            <div className={shoppingCss.progress}>
              <h3>{dm.week}</h3>
              <span>
                {mm.planned(meals.length)} · {mm.free(7 - meals.length)}
              </span>
            </div>
            <ol className={css.days}>
              {Array.from({ length: 7 }, (_, i) => {
                const date = addDays(week, i);
                const meal = meals.find((m) => m.date === date);
                const title = meal ? mealTitle(meal) : '';
                const label = dateLabel(date);
                return (
                  <li key={date}>
                    <button
                      type="button"
                      aria-current={date === today ? 'date' : undefined}
                      aria-label={
                        meal
                          ? mm.edit + ' ' + label + ' · ' + title
                          : mm.plan + ' ' + label
                      }
                      onClick={(e) => open(e.currentTarget, date)}
                    >
                      <time dateTime={date}>{label.split(' ')[0]}</time>
                      <span>
                        {meal ? title : <span aria-hidden="true">+</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            <Link to={path(id) + '/week/' + week}>{mm.title}</Link>
          </div>
        </div>
        {selection && (
          <MealAction
            {...props}
            selection={selection}
            close={() => select(undefined)}
            announce={announce}
          />
        )}
      </section>
      <QuickShopping
        input={groceryInput}
        shopping={shopping}
        href={shoppingPath}
        save={async (change, signal) => {
          try {
            await api(
              '/api' + shoppingPath,
              shoppingList,
              { method: 'POST', csrf: session.csrfToken, body: change },
              signal,
            );
          } catch (error) {
            if (error instanceof ApiError && error.status === 409)
              await refresh();
            throw error;
          }
          signal.throwIfAborted();
          await refresh();
        }}
      />
    </div>
  );
}

function MealAction({
  session,
  id,
  data,
  selection,
  close,
  refresh,
  announce,
}: Omit<Week, 'shortcut' | 'handled'> & {
  selection: Selection;
  close: () => void;
  announce: (text: string) => void;
}) {
  const { date, cook, revision } = selection;
  const url = '/api' + path(id) + '/weeks/' + data.week;
  const actor = session.user!.id;
  // The editor owns the versions seen on open. The dashboard continues checking
  // access and live changes. A competing write conflicts on save.
  const draft = useQuery({
    ...read,
    queryKey: ['food-dashboard-draft', actor, id, date, revision, cook],
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      const [plan, recipes] = await Promise.all([
        api(url, mealWeek, undefined, signal),
        cook
          ? undefined
          : api('/api' + path(id) + '/recipes', recipeList, undefined, signal),
      ]);
      return {
        date,
        meal: plan.meals.find((m) => m.date === date),
        recipes: recipes?.items ?? [],
        preferred: undefined,
        recent: plan.recent,
      };
    },
  });
  useCheckAccess(draft.error);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const reload = async () => {
    await refresh();
    close();
  };
  async function save(change: MealCommand) {
    const control = new AbortController();
    request.current = control;
    await api(
      url,
      mealWeek,
      { method: 'POST', csrf: session.csrfToken, body: change },
      control.signal,
    );
    control.signal.throwIfAborted();
    announce('target' in change ? mm.targetSaved(change.target) : mm.saved);
    await reload();
  }
  if (draft.error)
    return (
      <>
        <ReadError error={draft.error} retry={() => void draft.refetch()} />
        <Button onClick={close}>{f.cancel}</Button>
      </>
    );
  if (!draft.data) return <Loading />;
  const { meal } = draft.data;
  if (meal?.revision !== revision || (cook && !meal?.snapshot))
    return (
      <>
        <p role="alert">{mm.conflict}</p>
        <Button onClick={() => void reload()}>{mm.retry}</Button>
      </>
    );
  if (cook && meal?.snapshot)
    return (
      <>
        <div className={css.header}>
          <h3>{meal.snapshot.title}</h3>
          <Button autoFocus onClick={close}>
            {mm.close}
          </Button>
        </div>
        <div className={mealCss.cooking}>
          <Cooking recipe={meal.snapshot} initialServings={meal.servings} />
        </div>
      </>
    );
  return (
    <>
      <h3>{dateLabel(date)}</h3>
      <MealEditor
        draft={draft.data}
        cancel={close}
        reload={reload}
        save={save}
      />
    </>
  );
}
