import { PageHeading } from '../page-help';
import { sm } from './shopping-messages';
import { mm } from './meal-messages';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import type { Session } from '@kompass/contracts/accounts';
import { overviewSchema } from '@kompass/contracts/overview';
import {
  contentOf,
  recipeList,
  recipeDTO,
  type Content,
  type Recipe,
} from '@kompass/contracts/food';
import { Button, Field, Select } from '@kompass/design-system';
import { api } from '../account/api';
import { Loading } from '../account/shared';
import { Revalidation } from '../account/revalidation';
import {
  ReadError,
  SaveForm,
  styles,
  WorkspaceFrame,
} from '../planning/shared';
import { RecipeEditor } from './editor';
import { Cooking } from './cooking';
import { f } from './messages';
import css from './food.module.css';

const path = (id: string) => '/workspaces/' + id + '/food';
const readOptions = {
  retry: false,
  networkMode: 'always',
  refetchOnReconnect: 'always',
  gcTime: 0,
} as const;
function Destination({ session }: { session: Session }) {
  const query = useQuery({
    ...readOptions,
    queryKey: ['food-workspaces', session.user!.id],
    queryFn: ({ signal }) =>
      api('/api/overview', overviewSchema, undefined, signal),
  });
  if (query.error)
    return <ReadError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data || query.isFetching) return <Loading />;
  const groups = query.data.workspaces.filter((w) => w.kind === 'group');
  if (groups.length < 2)
    return (
      <Navigate
        replace
        to={path(groups[0]?.id ?? session.user!.personalWorkspaceId)}
      />
    );
  return (
    <div className={styles.card}>
      <PageHeading>{f.title}</PageHeading>
      <p>{f.choose}</p>
      {query.data.workspaces.map((w) => (
        <Link className={styles.link} key={w.id} to={path(w.id)}>
          {w.kind === 'personal'
            ? f.personal
            : f.group +
              ' · ' +
              w.name +
              (groups.filter((g) => g.name === w.name).length > 1
                ? ' · ' + w.id
                : '')}
        </Link>
      ))}
    </div>
  );
}
export function FoodPage({ session }: { session: Session }) {
  const { id } = useParams();
  return id ? (
    <WorkspaceFrame session={session}>
      {(workspace) => (
        <Collection key={workspace} id={workspace} session={session} />
      )}
    </WorkspaceFrame>
  ) : (
    <Destination session={session} />
  );
}
type Draft = { initial?: Content & { id: string }; version?: number };
const empty = { search: '', category: '', tag: '', minutes: '' };
function Collection({ id, session }: { id: string; session: Session }) {
  const [view, setView] = useState<'recipes' | 'favorites' | 'archive'>(
    'recipes',
  );
  const [after, cursor] = useState('');
  const [list, setList] = useState(false);
  const [filters, filter] = useState(empty);
  const [expanded, expand] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const [selected, open] = useState<string>();
  const [draft, edit] = useState<Draft>();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const archive = view === 'archive';
  const root = '/api' + path(id) + '/recipes';
  const query = useQuery({
    ...readOptions,
    queryKey: ['food', session.user!.id, id, archive, after],
    queryFn: ({ signal }) =>
      api(
        root +
          (archive ? '?archive=yes' + (after ? '&after=' + after : '') : ''),
        recipeList,
        undefined,
        signal,
      ),
  });
  async function write(suffix: string, body: object) {
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    const result = await api(
      root + suffix,
      recipeDTO,
      { method: 'POST', csrf: session.csrfToken, body },
      request.signal,
    );
    request.signal.throwIfAborted();
    return result;
  }
  function reset() {
    filter(empty);
    setView('recipes');
    cursor('');
    open(undefined);
    edit(undefined);
  }
  const shown = !draft && query.data?.items.find((r) => r.id === selected)?.id;
  useEffect(() => {
    if (shown) heading.current?.focus();
  }, [shown]);
  const retry = (
    <ReadError error={query.error} retry={() => void query.refetch()} />
  );
  if (!query.data) return query.error ? retry : <Loading />;
  const { items, next } = query.data;
  const recipe = items.find((r) => r.id === selected);
  const options = (key: 'categories' | 'tags') =>
    [...new Set(items.flatMap((r) => r[key]))].sort((a, b) =>
      a.localeCompare(b, 'sv'),
    );
  const search = filters.search.trim().toLocaleLowerCase('sv');
  const visible = items.filter(
    (r) =>
      archive ||
      ((view !== 'favorites' || r.favorite) &&
        (!filters.category || r.categories.includes(filters.category)) &&
        (!filters.tag || r.tags.includes(filters.tag)) &&
        (!filters.minutes || r.prep <= Number(filters.minutes)) &&
        [r.title, ...r.ingredients.map((row) => row.name)].some((x) =>
          x.toLocaleLowerCase('sv').includes(search),
        )),
  );
  const active = Object.values(filters).some(Boolean);
  return (
    <Revalidation
      pending={query.isFetching}
      error={query.error}
      fallback={query.error ? retry : undefined}
    >
      <div className={css.bar}>
        <div>
          <PageHeading ref={heading} tabIndex={-1}>
            {draft
              ? draft.version
                ? f.edit
                : f.create
              : (recipe?.title ?? f.title)}
          </PageHeading>
          <p className={styles.meta}>
            {id === session.user!.personalWorkspaceId ? f.private : f.shared}
          </p>
        </div>
        {!draft && (
          <Link
            to={path(id) + '/week'}
            state={recipe && !archive ? { recipe: recipe.id } : null}
          >
            {mm.title}
          </Link>
        )}
        {!draft && (
          <Link
            to={path(id) + '/shopping'}
            state={recipe && !archive ? { recipe: recipe.id } : null}
          >
            {recipe && !archive ? sm.direct : sm.title}
          </Link>
        )}
        {!draft &&
          (recipe ? (
            <Button onClick={() => open(undefined)}>{f.back}</Button>
          ) : (
            !archive && <Button onClick={() => edit({})}>{f.create}</Button>
          ))}
      </div>
      {draft ? (
        <RecipeEditor
          key={draft.version ?? 'new'}
          initial={draft.initial}
          cancel={() => {
            pending.current?.abort();
            edit(undefined);
          }}
          reload={
            draft.version
              ? async () => {
                  const result = await query.refetch({ throwOnError: true });
                  const latest = result.data?.items.find(
                    (r) => r.id === draft.initial?.id,
                  );
                  edit((current) =>
                    current !== draft
                      ? current
                      : latest
                        ? { initial: latest, version: latest.version }
                        : undefined,
                  );
                }
              : undefined
          }
          save={async (input) => {
            const saved = draft.version
              ? await write('/' + input.id + '/edit', {
                  ...input,
                  expectedVersion: draft.version,
                  archived: false,
                })
              : await write('', input);
            reset();
            open(saved.id);
            void query.refetch();
          }}
        />
      ) : recipe ? (
        <div className={styles.page} key={recipe.id + '-' + recipe.version}>
          <div className={css.tools}>
            {!archive && (
              <>
                <Favorite
                  recipe={recipe}
                  save={async (favorite) => {
                    await write('/' + recipe.id + '/favorite', { favorite });
                    await query.refetch();
                  }}
                />
                <Button
                  onClick={() =>
                    edit({ initial: recipe, version: recipe.version })
                  }
                >
                  {f.edit}
                </Button>
                <Button
                  onClick={() =>
                    edit({
                      initial: {
                        ...contentOf(recipe),
                        title: f
                          .copy(recipe.title)
                          .slice(0, 100)
                          .replace(/[\uD800-\uDBFF]$/, ''),
                        id: crypto.randomUUID(),
                      },
                    })
                  }
                >
                  {f.duplicate}
                </Button>
              </>
            )}
            {archive && <p>{f.archived}</p>}
            <SaveForm
              messages={{ RANGE_TOO_LARGE: f.full }}
              label={archive ? f.restore : f.store}
              reload={async () => {
                await query.refetch({ throwOnError: true });
              }}
              action={async () => {
                await write('/' + recipe.id + '/edit', {
                  ...contentOf(recipe),
                  id: recipe.id,
                  archived: !archive,
                  expectedVersion: recipe.version,
                });
                reset();
                if (!archive) void query.refetch();
              }}
            />
          </div>
          <Cooking recipe={recipe} />
        </div>
      ) : (
        <>
          <div className={css.bar}>
            <div className={css.switches}>
              {(['recipes', 'favorites', 'archive'] as const).map((tab) => (
                <button
                  type="button"
                  key={tab}
                  aria-pressed={tab === view}
                  onClick={() => {
                    reset();
                    setView(tab);
                  }}
                >
                  {f[tab]}
                </button>
              ))}
            </div>
            <div className={css.switches}>
              <button
                type="button"
                aria-pressed={!list}
                onClick={() => setList(false)}
              >
                {f.grid}
              </button>
              <button
                type="button"
                aria-pressed={list}
                onClick={() => setList(true)}
              >
                {f.list}
              </button>
            </div>
          </div>
          {archive ? (
            <p className={styles.meta}>{f.archivedPage}</p>
          ) : (
            items.length > 0 && (
              <div className={css.search}>
                <Field
                  label={f.search}
                  type="search"
                  placeholder={f.placeholder}
                  value={filters.search}
                  onChange={(e) =>
                    filter({ ...filters, search: e.target.value })
                  }
                />
                <Button
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                >
                  {f.filter}
                </Button>
                {expanded && (
                  <div className={css.filters}>
                    <Select
                      label={f.category}
                      value={filters.category}
                      onChange={(e) =>
                        filter({ ...filters, category: e.target.value })
                      }
                    >
                      <option value="">{f.all}</option>
                      {options('categories').map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </Select>
                    <Select
                      label={f.tag}
                      value={filters.tag}
                      onChange={(e) =>
                        filter({ ...filters, tag: e.target.value })
                      }
                    >
                      <option value="">{f.all}</option>
                      {options('tags').map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </Select>
                    <Field
                      label={f.maxPrep}
                      type="number"
                      min={0}
                      max={1440}
                      value={filters.minutes}
                      onChange={(e) =>
                        filter({ ...filters, minutes: e.target.value })
                      }
                    />
                  </div>
                )}
                {active && (
                  <button
                    type="button"
                    className={css.link}
                    onClick={() => filter(empty)}
                  >
                    {f.reset}
                  </button>
                )}
              </div>
            )
          )}
          {visible.length ? (
            <ul className={list ? styles.list : css.grid}>
              {visible.map((r) => (
                <li key={r.id}>
                  <button
                    className={css.tile}
                    data-list={list}
                    aria-label={r.title}
                    onClick={() => open(r.id)}
                  >
                    <strong>{r.title}</strong>
                    <span>
                      {[
                        f.portions(r.servings),
                        r.prep + r.cook ? f.minutes(r.prep + r.cook) : '',
                        ...r.categories,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                    {r.favorite && (
                      <span className={css.star}>{f.favorites}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.card} role="status">
              {archive
                ? f.emptyArchive
                : active
                  ? f.noMatch
                  : view === 'favorites'
                    ? f.emptyFavorites
                    : f.empty}
            </p>
          )}
          {archive && (
            <div className={styles.actions}>
              {after && <Button onClick={() => cursor('')}>{f.first}</Button>}
              {next && <Button onClick={() => cursor(next)}>{f.next}</Button>}
            </div>
          )}
        </>
      )}
    </Revalidation>
  );
}
function Favorite({
  recipe,
  save,
}: {
  recipe: Recipe;
  save: (value: boolean) => Promise<void>;
}) {
  const [optimistic, set] = useState<boolean>();
  const [failed, fail] = useState(false);
  return (
    <>
      <Button
        disabled={optimistic !== undefined}
        onClick={async () => {
          fail(false);
          set(!recipe.favorite);
          try {
            await save(!recipe.favorite);
          } catch {
            fail(true);
          } finally {
            set(undefined);
          }
        }}
      >
        {(optimistic ?? recipe.favorite) ? f.removeFavorite : f.addFavorite}
      </Button>
      {failed && <p role="alert">{f.favoriteFailure}</p>}
    </>
  );
}
