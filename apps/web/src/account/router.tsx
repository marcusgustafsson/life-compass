import { ResponsibilitiesPage } from '../responsibilities/page';
import { disablePush } from '../reminders/push';
import { DreamsPage } from '../direction/dreams';
import { ReflectionHistory } from '../direction/history';
import { CheckInsPage } from '../check-ins/page';
import { MealsPage } from '../food/meal-week';
import { FoodPage } from '../food/page';
import { FinanceScenariosPage } from '../finance-scenarios/page';
import { FinancePlanningPage } from '../finance-planning/page';
import { FinancePage } from '../finance/page';
import { RemindersPage } from '../reminders/page';
import { WeeklyPage } from '../weekly/page';
import { RecurrencePage } from '../recurrence/page';
import { CalendarPage } from '../calendar/page';
import { EverydayPage } from '../everyday/page';
import { GoalsPage } from '../planning/goals-page';
import { AnnualPage } from '../planning/annual-page';
import { Revalidation } from './revalidation';
import { SharingPage } from '../planning/sharing';
import { FamilyPage } from '../family/page';
import { WheelPage } from '../planning/wheel';
import { CompassPage } from '../planning/compass';
import { OverviewPage } from '../overview/page';
import { WorkspaceSelector, useWorkspaceView } from '../workspace-navigation';
import { MemberNavigation } from '../member-navigation';
import { GuidanceProvider } from '../intro';
import { helpFor } from '../page-help';
import { useEffect, useState, useCallback, useRef } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from 'react-router';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';
import { sessionSchema } from '@kompass/contracts/accounts';
import { Shell } from '../shell';
import { App } from '../app';
import { api, abortPrivateRequests } from './api';
import {
  announceSessionChange,
  listenForSessionChange,
  type PrivacyChange,
} from './privacy';
import {
  AccountPage,
  Onboarding,
  SignInRequired,
  IdentityBar,
  NotFound,
} from './account';
import { GroupsPage, GroupPage, JoinPage } from './groups';
import { ErrorNotice, Loading } from './shared';
import styles from './pages.module.css';
function AccountRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const authChanged =
    new URLSearchParams(location.search).get('auth') === 'changed';
  const client = useQueryClient();
  const [remoteLogout, setRemoteLogout] = useState(false);
  const query = useQuery({
    enabled: !remoteLogout,
    queryKey: ['session'],
    queryFn: ({ signal }) =>
      api('/api/session', sessionSchema, undefined, signal),
    retry: false,
    staleTime: 0,
  });
  const [resetting, setResetting] = useState(false);
  const resetVersion = useRef(0);
  const reset = useCallback(
    async (kind: PrivacyChange) => {
      const version = ++resetVersion.current;
      setResetting(true);
      setRemoteLogout(kind === 'logout');
      abortPrivateRequests();
      await client.cancelQueries();
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== 'session' });
      if (kind !== 'logout')
        await client.invalidateQueries({ queryKey: ['session'] });
      if (resetVersion.current === version) setResetting(false);
    },
    [client],
  );
  useEffect(
    () =>
      listenForSessionChange((kind) => {
        void reset(kind);
      }),
    [reset],
  );
  useEffect(() => {
    if (authChanged) {
      announceSessionChange();
      const params = new URLSearchParams(location.search);
      params.delete('auth');
      void navigate(
        { pathname: location.pathname, search: params.toString() },
        { replace: true },
      );
    }
  }, [authChanged, location.search, location.pathname, navigate]);
  const userId = query.data?.user?.id;
  useEffect(() => {
    const stale = {
      predicate: (q: { queryKey: readonly unknown[] }) =>
        q.queryKey[0] !== 'session' && q.queryKey[1] !== userId,
    };
    void client.cancelQueries(stale).then(() => client.removeQueries(stale));
  }, [client, userId]);
  const previousPath = useRef(location.pathname);
  useEffect(() => {
    if (previousPath.current === location.pathname) return;
    const withinOverview =
      previousPath.current.startsWith('/overview') &&
      location.pathname.startsWith('/overview');
    previousPath.current = location.pathname;
    if (!withinOverview) document.getElementById('main-content')?.focus();
  }, [location.pathname]);
  const member =
    !remoteLogout && !resetting && !authChanged && query.data?.user?.onboarded
      ? query.data.user
      : undefined;
  const showMenu = member && !query.isFetching && !query.isError;
  const view = useWorkspaceView(member?.id, location.pathname);
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem('kompass-compact-menu') === '1';
    } catch {
      return false;
    }
  });
  const changeDensity = (value: boolean) => {
    setCompact(value);
    try {
      localStorage.setItem('kompass-compact-menu', value ? '1' : '0');
    } catch {
      /* Session only when storage is disabled. */
    }
  };
  const guide =
    member && !view.error
      ? helpFor(location.pathname, location.search, view.destination?.kind)
      : undefined;
  const signedOut = (
    <SignInRequired
      inviteOnly={query.data?.inviteOnly}
      inviteClientId={query.data?.inviteClientId}
    />
  );
  let content;
  if (remoteLogout) content = signedOut;
  else if (resetting || authChanged) content = <Loading />;
  else if (query.isError && !query.data)
    content = (
      <ErrorNotice error={query.error} retry={() => void query.refetch()} />
    );
  else if (!query.data) content = <Loading />;
  else {
    const session = query.data;
    content = (
      <Revalidation
        pending={query.isFetching}
        error={query.error}
        fallback={
          query.error ? (
            <ErrorNotice
              error={query.error}
              retry={() => void query.refetch()}
            />
          ) : undefined
        }
      >
        <div key={session.user?.id ?? 'anonymous'} className={styles.page}>
          {session.user && (
            <IdentityBar
              session={session}
              showIntro={!!guide && location.pathname.startsWith('/overview')}
              logout={async () => {
                await disablePush(session.csrfToken).catch(() => {});
                const result = await api(
                  '/auth/logout',
                  z.object({ redirect: z.string() }),
                  { method: 'POST', csrf: session.csrfToken, body: {} },
                );
                announceSessionChange('logout');
                abortPrivateRequests();
                await client.cancelQueries();
                client.clear();
                window.location.assign(result.redirect);
              }}
            />
          )}
          {session.user && !session.user.onboarded ? (
            <Onboarding session={session} refresh={() => query.refetch()} />
          ) : (
            <Routes>
              <Route
                path="/workspaces/:id/family"
                element={
                  session.user ? (
                    <FamilyPage session={session} view={view} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/relationship"
                element={
                  session.user ? (
                    <CompassPage session={session} view={view} relationship />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/check-ins"
                element={
                  session.user ? <CheckInsPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/finance/scenarios"
                element={
                  session.user ? (
                    <FinanceScenariosPage session={session} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/finance/planning"
                element={
                  session.user ? (
                    <FinancePlanningPage session={session} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/finance"
                element={
                  session.user ? <FinancePage session={session} /> : signedOut
                }
              />

              <Route
                path="/workspaces/:id/reminders"
                element={
                  session.user ? <RemindersPage session={session} /> : signedOut
                }
              />

              <Route
                path="/workspaces/:id/responsibilities"
                element={
                  session.user ? (
                    <ResponsibilitiesPage session={session} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/week/:week?"
                element={
                  session.user ? <WeeklyPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/recurrence"
                element={
                  session.user ? (
                    <RecurrencePage session={session} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/tasks"
                element={
                  session.user ? (
                    <EverydayPage session={session} mode="tasks" />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/food"
                element={
                  session.user ? <FoodPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/food"
                element={
                  session.user ? <FoodPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/food/week/:week?"
                element={
                  session.user ? <MealsPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/food/shopping/:week?"
                element={
                  session.user ? (
                    <MealsPage shopping session={session} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/calendar"
                element={
                  session.user ? <CalendarPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/projects"
                element={
                  session.user ? (
                    <EverydayPage session={session} mode="projects" />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/projects/:projectId"
                element={
                  session.user ? (
                    <EverydayPage session={session} mode="projects" />
                  ) : (
                    signedOut
                  )
                }
              />

              <Route
                path="/workspaces/:id/dreams"
                element={
                  session.user ? <DreamsPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/history/:year"
                element={
                  session.user ? (
                    <ReflectionHistory session={session} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/goals"
                element={
                  session.user ? <GoalsPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/shared"
                element={
                  session.user ? <SharingPage session={session} /> : signedOut
                }
              />
              <Route
                path="/workspaces/:id/wheel"
                element={
                  session.user ? (
                    <WheelPage session={session} view={view} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/compass"
                element={
                  session.user ? (
                    <CompassPage session={session} view={view} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/workspaces/:id/year/:year"
                element={
                  session.user ? <AnnualPage session={session} /> : signedOut
                }
              />
              <Route
                path="/overview/:id?"
                element={
                  session.user ? (
                    <OverviewPage session={session} view={view} />
                  ) : (
                    signedOut
                  )
                }
              />
              <Route
                path="/account"
                element={
                  <AccountPage
                    session={session}
                    compact={compact}
                    changeDensity={changeDensity}
                    refresh={() => query.refetch()}
                  />
                }
              />
              <Route
                path="/groups"
                element={
                  session.user ? <GroupsPage session={session} /> : signedOut
                }
              />
              <Route
                path="/groups/:id"
                element={
                  session.user ? <GroupPage session={session} /> : signedOut
                }
              />
              <Route
                path="/join/:token"
                element={
                  session.user ? <JoinPage session={session} /> : signedOut
                }
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
          )}
        </div>
      </Revalidation>
    );
  }
  return (
    <GuidanceProvider
      key={userId}
      guide={guide}
      group={view.destination?.kind === 'group'}
    >
      <Shell
        currentPath={location.pathname}
        accountMode
        compact={compact}
        selector={showMenu ? <WorkspaceSelector view={view} /> : undefined}
        navigation={showMenu ? <MemberNavigation view={view} /> : undefined}
      >
        {content}
      </Shell>
    </GuidanceProvider>
  );
}
export function RouterApp() {
  const [client] = useState(() => new QueryClient());
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route
          path="*"
          element={
            <QueryClientProvider client={client}>
              <AccountRoutes />
            </QueryClientProvider>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
