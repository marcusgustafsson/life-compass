import { useDraftGuard } from '../weekly/draft-guard';
import { PageHeading } from '../page-help';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Field } from '@kompass/design-system';
import {
  recipeList,
  shoppingList,
  type ShoppingList,
  type ShoppingCommand,
  type ShoppingItem,
} from '@kompass/contracts/food';
import type { Session } from '@kompass/contracts/accounts';
import { api, ApiError } from '../account/api';
import { accessDenied, Revalidation } from '../account/revalidation';
import { accessChanged } from '../account/privacy';
import { Loading } from '../account/shared';
import { ReadError, styles } from '../planning/shared';
import { dateLabel } from '../calendar/dates';
import { f } from './messages';
import { mm } from './meal-messages';
import { sm } from './shopping-messages';
import { ShoppingTrip } from './shopping-trip';
import { GroceryForm } from './grocery-form';
import weekCss from './meal.module.css';
import css from './shopping.module.css';

type Addition = ShoppingList['additions'][number];
type WithoutRequest<T> = T extends unknown ? Omit<T, 'requestId'> : never;
type Change = WithoutRequest<ShoppingCommand>;
const reference = (item: ShoppingItem) => ({
  id: item.id,
  expected: item.revision,
});
const format = (row: Pick<ShoppingItem, 'unit' | 'amount'>) =>
  row.unit ? row.amount + ' ' + f.units[row.unit] : '';
const categories = (left: string, right: string) => {
  const rank = (category: string) =>
    category === f.other
      ? 100
      : sm.categories.includes(category)
        ? sm.categories.indexOf(category)
        : 50;
  return rank(left) - rank(right) || left.localeCompare(right, 'sv');
};
const read = {
  retry: false,
  networkMode: 'always',
  refetchOnReconnect: 'always',
  gcTime: 0,
} as const;
export function Shopping({
  id,
  session,
  week,
  navigation,
  embedded = false,
}: {
  id: string;
  session: Session;
  week: string;
  navigation: ReactNode;
  embedded?: boolean;
}) {
  const base = '/workspaces/' + id + '/food';
  const menu = base + '/week/' + week;
  const url = '/api' + base + '/shopping/' + week;
  const client = useQueryClient();
  const key = ['shopping', session.user!.id, id, week];
  const location = useLocation();
  const navigate = useNavigate();
  const selected = embedded ? undefined : location.state?.recipe;
  const [offline, setOffline] = useState(!navigator.onLine);
  const [pending, setPending] = useState<Change>();
  const [filter, search] = useState('');
  const [expanded, expand] = useState<{ id: string }>();
  const [editing, edit] = useState<Addition>();
  const [drop, remove] = useState<Addition>();
  const [clearing, clear] = useState<ShoppingItem[]>();
  const [error, fail] = useState('');
  const [notice, announce] = useState('');
  const [undo, setUndo] = useState<{
    item: ShoppingItem;
    previous: ShoppingItem['status'];
  }>();
  useDraftGuard(!!pending || !!editing);
  const checklist = useRef<HTMLDivElement>(null);
  const prompt = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (drop) prompt.current?.focus();
  }, [drop]);
  const request = useRef<AbortController | null>(null);
  // Retain a failed submission per action while other changes are in flight.
  const retries = useRef(
    new Map<Change['action'], { body: string; id: string }>(),
  );
  const query = useQuery({
    ...read,
    queryKey: key,
    queryFn: ({ signal }) => api(url, shoppingList, undefined, signal),
    refetchInterval: pending || offline ? false : 4000,
  });
  const recipes = useQuery({
    ...read,
    queryKey: ['food', session.user!.id, id, false, ''],
    enabled: !!selected,
    queryFn: ({ signal }) =>
      api('/api' + base + '/recipes', recipeList, undefined, signal),
  });
  const denial = [query.error, recipes.error].find(accessDenied);
  useEffect(() => {
    if (denial) window.dispatchEvent(new Event(accessChanged));
  }, [denial]);
  useEffect(() => {
    const disconnected = () => setOffline(true);
    const connected = () => setOffline(false);
    window.addEventListener('offline', disconnected);
    window.addEventListener('online', connected);
    return () => {
      request.current?.abort();
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('online', connected);
    };
  }, []);
  const failure = denial ?? query.error ?? (selected ? recipes.error : null);
  const fallback = failure ? (
    <ReadError
      error={failure}
      retry={() => {
        void query.refetch();
        if (selected) void recipes.refetch();
      }}
    />
  ) : undefined;
  if (!query.data || (selected && !recipes.data))
    return fallback ?? <Loading />;
  const list: ShoppingList = query.data;
  const latest = editing && list.additions.find((a) => a.id === editing.id);
  const stale = editing && latest?.revision !== editing.revision;
  const included = new Set(
    list.items.flatMap((row) => row.sources.map((s) => s.additionId)),
  );
  const hidden = list.additions.filter((a) => !included.has(a.id));
  const recipe = recipes.data?.items.find((r) => r.id === selected);
  const disabled = offline || !!pending;
  const rows = list.items.map((row) =>
    pending?.action === 'mark' && pending.id === row.id
      ? { ...row, status: pending.status }
      : row,
  );
  const open = rows.filter((row) => row.status === 'open');
  const purchased = rows.filter((row) => row.status === 'purchased');
  const term = filter.trim().toLocaleLowerCase('sv');
  const visible = rows.filter((row) =>
    [row.name, row.category, ...row.sources.map((s) => s.name)].some((t) =>
      t.toLocaleLowerCase('sv').includes(term),
    ),
  );
  const groups = [
    ...new Set(
      visible.filter((r) => r.status === 'open').map((r) => r.category),
    ),
  ].sort(categories);
  const resetRecipe = () => {
    retries.current.delete('recipe');
    void navigate(location.pathname, { replace: true, state: null });
  };
  const alerts = (
    <>
      {offline && <p role="status">{sm.offline}</p>}
      {error && <p role="alert">{error}</p>}
    </>
  );
  async function submit(change: Change) {
    if (request.current || offline || !navigator.onLine) return false;
    const control = new AbortController();
    request.current = control;
    const body = JSON.stringify(change);
    const retry = retries.current.get(change.action);
    const requestId = retry?.body === body ? retry.id : crypto.randomUUID();
    retries.current.set(change.action, { body, id: requestId });
    setPending(change);
    fail('');
    announce('');
    setUndo(undefined);
    try {
      await client.cancelQueries({ queryKey: key });
      const result = await api(
        url,
        shoppingList,
        {
          method: 'POST',
          csrf: session.csrfToken,
          body: { ...change, requestId },
        },
        control.signal,
      );
      control.signal.throwIfAborted();
      await client.cancelQueries({ queryKey: key });
      control.signal.throwIfAborted();
      client.setQueryData(key, result);
      retries.current.delete(change.action);
      if (
        change.action === 'edit' ||
        (change.action === 'drop' && editing?.id === change.id)
      )
        edit(undefined);
      remove(undefined);
      clear(undefined);
      // A newer disclosure belongs to the user, even if they reopened the same item.
      expand((current) => (current === expanded ? undefined : current));
      if (
        change.action === 'add' ||
        change.action === 'recipe' ||
        change.action === 'edit'
      )
        search('');
      if (change.action === 'recipe') resetRecipe();
      const checked =
        change.action === 'mark' && change.status !== 'open'
          ? result.items.find(
              (r) => r.id === change.id && r.status === change.status,
            )
          : undefined;
      if (checked) {
        const previous = list.items.find((i) => i.id === checked.id);
        if (previous) setUndo({ item: checked, previous: previous.status });
      }
      if (change.action === 'assign') {
        for (const scope of [
          'everyday',
          'everyday-summary',
          'weekly',
          'calendar',
        ])
          void client.invalidateQueries({
            queryKey: [scope, session.user!.id, id],
          });
      }
      announce(
        checked
          ? sm.marked(checked.name)
          : change.action === 'assign'
            ? sm.tripSaved
            : sm.saved,
      );
      return true;
    } catch (e) {
      if (!control.signal.aborted) {
        if (e instanceof ApiError && e.status === 409) {
          fail(sm.conflict);
          remove(undefined);
          clear(undefined);
          void query.refetch();
          if (selected) void recipes.refetch();
        } else
          fail(
            e instanceof ApiError && e.code === 'RANGE_TOO_LARGE'
              ? sm.full
              : sm.failed,
          );
      }
      return false;
    } finally {
      if (request.current === control) {
        request.current = null;
        setPending(undefined);
      }
    }
  }
  const mark = (row: ShoppingItem, status: ShoppingItem['status']) =>
    void submit({ action: 'mark', ...reference(row), status });
  function section(title: string, items: ShoppingItem[], state: string) {
    if (!items.length) return null;
    return (
      <section className={css.section} key={state + title}>
        <h2>{title}</h2>
        <ul className={css.items}>
          {items.map((row) => (
            <li key={row.id}>
              <div className={css.row}>
                <label>
                  <input
                    type="checkbox"
                    checked={row.status !== 'open'}
                    disabled={disabled}
                    onChange={() =>
                      mark(row, row.status === 'open' ? 'purchased' : 'open')
                    }
                  />
                  <span>{row.name}</span>
                  <strong>{format(row)}</strong>
                </label>
                <button
                  type="button"
                  className={css.more}
                  aria-expanded={expanded?.id === row.id}
                  aria-label={sm.more(row.name)}
                  onClick={() =>
                    expand(expanded?.id === row.id ? undefined : { id: row.id })
                  }
                >
                  •••
                </button>
              </div>
              {expanded?.id === row.id && (
                <div className={css.detail}>
                  <Button
                    disabled={disabled}
                    onClick={() =>
                      mark(row, row.status === 'home' ? 'open' : 'home')
                    }
                  >
                    {row.status === 'home' ? sm.back : sm.home}
                  </Button>
                  {row.sources.map((s, i) => {
                    const addition = list.additions.find(
                      (a) => a.id === s.additionId,
                    );
                    return (
                      <div key={i} className={css.source}>
                        <span>
                          {s.origin === 'meal'
                            ? dateLabel(s.date) + ' · ' + s.title
                            : s.origin === 'recipe'
                              ? sm.directLabel + ' · ' + s.title
                              : sm.manual}{' '}
                          · {s.name} {format(s)}
                        </span>
                        {addition ? (
                          <div className={styles.actions}>
                            {addition.item && (
                              <Button
                                disabled={disabled || !!editing}
                                onClick={() => {
                                  edit(addition);
                                  remove(undefined);
                                }}
                              >
                                {sm.edit}
                              </Button>
                            )}
                            <Button
                              disabled={disabled}
                              onClick={() => remove(addition)}
                            >
                              {addition.item ? sm.remove : sm.removeRecipe}
                            </Button>
                          </div>
                        ) : (
                          <Link to={menu}>{sm.editMeal}</Link>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <Revalidation pending={false} error={failure} fallback={fallback}>
      {!embedded && (
        <header className={weekCss.header}>
          <div>
            <PageHeading>{sm.title}</PageHeading>
            <p className={styles.meta}>
              {session.user!.personalWorkspaceId === id
                ? sm.private
                : sm.shared}
            </p>
          </div>
          <div className={styles.actions}>
            {visible.length > 0 && (
              <Button
                disabled={disabled}
                onClick={() => {
                  const first =
                    checklist.current?.querySelector<HTMLInputElement>(
                      'input[type=checkbox]',
                    );
                  first?.focus({ preventScroll: true });
                  first?.scrollIntoView({ block: 'center' });
                }}
              >
                {sm.jump}
              </Button>
            )}
            <Link to={menu}>{mm.title}</Link>
            <Link to={base}>{f.recipes}</Link>
          </div>
        </header>
      )}
      {navigation}
      {selected && (
        <section className={styles.card}>
          {recipe ? (
            <form
              className={css.add}
              onSubmit={(e) => {
                e.preventDefault();
                void submit({
                  action: 'recipe',
                  recipeId: recipe.id,
                  recipeVersion: recipe.version,
                  servings: Number(
                    new FormData(e.currentTarget).get('servings'),
                  ),
                });
              }}
            >
              <div>
                <h2>{recipe.title}</h2>
                <p className={styles.meta}>{sm.recipeHint}</p>
              </div>
              <Field
                label={f.servings}
                name="servings"
                type="number"
                min={1}
                max={100}
                required
                defaultValue={recipe.servings}
              />
              <Button
                type="submit"
                disabled={
                  disabled || recipe.ingredients.every((r) => r.optional)
                }
              >
                {sm.addRecipe}
              </Button>
              <Button disabled={disabled} onClick={resetRecipe}>
                {f.cancel}
              </Button>
            </form>
          ) : (
            <>
              <p role="alert">{sm.missing}</p>
              <Button onClick={resetRecipe}>{f.cancel}</Button>
            </>
          )}
        </section>
      )}
      <div className={css.layout}>
        <div className={css.controls}>
          <div className={css.panel}>
            <div className={css.progress}>
              <strong>{sm.remaining(open.length)}</strong>
              <span>
                {rows.length - open.length} / {rows.length}
              </span>
            </div>
            <progress
              aria-label={sm.progress}
              max={rows.length || 1}
              value={rows.length - open.length}
            />
            <div hidden={!!editing}>
              <GroceryForm
                disabled={disabled}
                save={(item) => submit({ action: 'add', item })}
                cancel={() => {}}
              />
            </div>
            {editing?.item && (
              <>
                {stale && (
                  <div>
                    <p role="alert">{latest ? sm.changed : sm.gone}</p>
                    {latest && (
                      <Button
                        disabled={disabled}
                        onClick={() => {
                          fail('');
                          edit(latest);
                        }}
                      >
                        {sm.reload}
                      </Button>
                    )}
                  </div>
                )}
                <GroceryForm
                  key={editing.revision}
                  initial={editing.item}
                  disabled={disabled}
                  stale={!!stale}
                  cancel={() => {
                    fail('');
                    edit(undefined);
                  }}
                  save={(item) =>
                    submit({
                      action: 'edit',
                      id: editing.id,
                      expected: editing.revision,
                      item,
                    })
                  }
                />
              </>
            )}
          </div>
          <ShoppingTrip
            task={list.task}
            assignees={list.assignees}
            workspace={id}
            disabled={disabled}
            save={submit}
          />
          <Field
            type="search"
            label={sm.search}
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div ref={checklist} className={css.list}>
          {alerts}
          {notice && (
            <div role="status" className={css.notice}>
              {notice}
              {undo &&
                list.items.some((i) => i.revision === undo.item.revision) && (
                  <Button
                    disabled={disabled}
                    onClick={() => mark(undo.item, undo.previous)}
                  >
                    {sm.undo}
                  </Button>
                )}
            </div>
          )}
          {drop && (
            <div className={css.panel}>
              <p tabIndex={-1} ref={prompt}>
                {drop.title} · {sm.dropHint}
              </p>
              <div className={styles.actions}>
                <Button
                  disabled={disabled}
                  onClick={() =>
                    void submit({
                      action: 'drop',
                      id: drop.id,
                      expected: drop.revision,
                    })
                  }
                >
                  {sm.confirmRemove}
                </Button>
                <Button disabled={disabled} onClick={() => remove(undefined)}>
                  {f.cancel}
                </Button>
              </div>
            </div>
          )}
          {!visible.length ? (
            <p className={styles.card}>
              {rows.length ? sm.noResults : sm.empty}
            </p>
          ) : (
            <>
              {!open.length && <p>{sm.allDone}</p>}
              {groups.map((name) =>
                section(
                  name,
                  visible.filter(
                    (r) => r.category === name && r.status === 'open',
                  ),
                  'open',
                ),
              )}
              {section(
                sm.home,
                visible.filter((r) => r.status === 'home'),
                'home',
              )}
              {section(
                sm.bought,
                visible.filter((r) => r.status === 'purchased'),
                'purchased',
              )}
            </>
          )}
          {!!hidden.length && !term && (
            <details className={css.panel}>
              <summary>{sm.hidden}</summary>
              {hidden.map((a) => (
                <div key={a.id} className={css.source}>
                  <span>
                    {a.title}{' '}
                    {a.item?.quantity && a.item.unit
                      ? a.item.quantity.replace('.', ',') +
                        ' ' +
                        f.units[a.item.unit]
                      : a.servings
                        ? a.servings + ' ' + f.servings.toLocaleLowerCase('sv')
                        : ''}
                  </span>
                  <Button disabled={disabled} onClick={() => remove(a)}>
                    {a.item ? sm.remove : sm.removeRecipe}
                  </Button>
                </div>
              ))}
            </details>
          )}
          {purchased.length > 0 &&
            !term &&
            (clearing ? (
              <div className={css.panel}>
                <p>{sm.warning(clearing.length)}</p>
                <div className={styles.actions}>
                  <Button
                    disabled={disabled}
                    onClick={() =>
                      void submit({
                        action: 'clear',
                        purchased: clearing.map(reference),
                      })
                    }
                  >
                    {sm.confirm}
                  </Button>
                  <Button disabled={disabled} onClick={() => clear(undefined)}>
                    {f.cancel}
                  </Button>
                </div>
              </div>
            ) : (
              <Button disabled={disabled} onClick={() => clear(purchased)}>
                {sm.clear}
              </Button>
            ))}
        </div>
      </div>
    </Revalidation>
  );
}
