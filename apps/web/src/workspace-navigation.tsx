import { calendarLocation } from '@kompass/contracts/calendar';
import { calendarPath } from './calendar/dates';
import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { matchPath, useNavigate, useLocation } from 'react-router';
import { Select } from '@kompass/design-system';
import {
  overviewSchema,
  type WorkspaceSummary,
} from '@kompass/contracts/overview';
import { api } from './account/api';
import { m } from './overview/messages';
import { sv } from './messages/sv';
export const title = (workspace: WorkspaceSummary) =>
  workspace.kind === 'personal' ? m.personal : workspace.name;
export function selectorLabel(
  workspace: WorkspaceSummary,
  choices: WorkspaceSummary[],
) {
  if (workspace.kind === 'personal') return m.personal;
  const duplicate =
    choices.filter((w) => title(w) === workspace.name).length > 1;
  if (!duplicate) return workspace.name;
  const short = workspace.id.slice(0, 8);
  return (
    workspace.name +
    ' · ' +
    (choices.some((w) => w.id !== workspace.id && w.id.startsWith(short))
      ? workspace.id
      : short)
  );
}

export function useWorkspaceView(actor: string | undefined, pathname: string) {
  const moduleRoute = matchPath('/workspaces/:id/*', pathname);
  const overview = matchPath('/overview/:id?', pathname);
  const id = moduleRoute?.params.id ?? overview?.params.id;
  const context = id ?? 'all';
  const client = useQueryClient();
  const selected = useQuery({
    queryKey: moduleRoute
      ? ['planning-workspace', actor, id]
      : [
          'overview',
          actor,
          context,
          overview
            ? 'overview'
            : pathname.startsWith('/groups/')
              ? 'membership'
              : 'account',
        ],
    // WorkspaceFrame owns module authorization and retries. Observe its result.
    enabled: !!actor && !moduleRoute,
    queryFn: ({ signal }) =>
      api(
        '/api/overview' + (id ? '/' + encodeURIComponent(id) : ''),
        overviewSchema,
        undefined,
        signal,
      ),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
  });
  const choiceQuery = useQuery({
    queryKey: [
      'overview',
      actor,
      'choices',
      context,
      moduleRoute ? 'module' : 'overview',
    ],
    queryFn: ({ signal }) =>
      api('/api/overview', overviewSchema, undefined, signal),
    retry: false,
    networkMode: 'always',
    refetchOnReconnect: 'always',
    enabled: !!actor && context !== 'all' && !selected.isError,
  });
  const choices = context === 'all' ? selected : choiceQuery;
  useEffect(() => {
    if (actor && selected.isError) {
      const otherContexts = {
        predicate: (q: { queryKey: readonly unknown[] }) =>
          q.queryKey[0] === 'overview' &&
          q.queryKey[1] === actor &&
          q.queryKey[2] !== context,
      };
      void client
        .cancelQueries(otherContexts)
        .then(() => client.removeQueries(otherContexts));
    }
  }, [selected.isError, selected.error, client, actor, context]);
  const error = selected.error ?? choices.error;

  const choicesLoading = choices.isPending || choices.isFetching;
  const available =
    !error && !choicesLoading ? (choices.data?.workspaces ?? []) : [];
  const loading = choicesLoading || selected.isPending || selected.isFetching;
  const destination = loading
    ? undefined
    : available.find((w) => (id ? w.id === id : w.kind === 'personal'));
  return {
    context,
    selected,
    choices,
    choicesLoading,
    available,
    loading,
    error,
    destination,
  };
}
export type WorkspaceView = ReturnType<typeof useWorkspaceView>;

// Keep dates and module names but never carry a resource id or filter to another workspace.
export function switchWorkspace(
  pathname: string,
  next: string,
  search: string,
) {
  if (next === 'all') return '/overview';
  const route = matchPath('/workspaces/:id/*', pathname)?.params['*'];
  if (!route) return '/overview/' + next;
  if (
    route === 'compass' &&
    new URLSearchParams(search).get('exercises') === '1'
  )
    return '/workspaces/' + next + '/compass?exercises=1';
  if (route === 'calendar') {
    const params = new URLSearchParams(search);
    const parsed = calendarLocation.safeParse(Object.fromEntries(params));
    if (parsed.success && params.size === 2)
      return calendarPath(next, parsed.data.date, parsed.data.view);
  }
  const path = route.startsWith('projects/') ? 'projects' : route;
  return '/workspaces/' + next + '/' + path;
}
export function WorkspaceSelector({ view }: { view: WorkspaceView }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { context, choicesLoading, available, error, choices, selected } = view;
  if (error)
    return pathname.startsWith('/overview') ||
      (pathname.startsWith('/workspaces/') && selected.error) ? null : (
      <button type="button" onClick={() => void choices.refetch()}>
        {sv.retryWorkspaces}
      </button>
    );
  return (
    <Select
      label={m.selector}
      value={context}
      aria-busy={choicesLoading}
      onChange={(event) =>
        void navigate(switchWorkspace(pathname, event.target.value, search))
      }
    >
      {choicesLoading ? (
        <option value={context}>{m.loadingChoices}</option>
      ) : (
        <>
          <option value="all">{sv.combined}</option>
          {available.map((w) => (
            <option key={w.id} value={w.id}>
              {w.kind === 'group'
                ? sv.group(selectorLabel(w, available))
                : m.personal}
            </option>
          ))}
        </>
      )}
    </Select>
  );
}
