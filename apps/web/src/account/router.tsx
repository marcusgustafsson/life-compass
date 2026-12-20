import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router';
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
import { api } from './api';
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
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['session'],
    queryFn: () => api('/api/session', sessionSchema),
    retry: false,
    staleTime: 0,
  });
  useEffect(() => {
    document.getElementById('main-content')?.focus();
  }, [location.pathname]);
  let content;
  if (query.isError)
    content = (
      <ErrorNotice error={query.error} retry={() => void query.refetch()} />
    );
  else if (query.isPending) content = <Loading />;
  else {
    const session = query.data;
    content = (
      <div className={styles.page}>
        {session.user && (
          <IdentityBar
            session={session}
            logout={async () => {
              const result = await api(
                '/auth/logout',
                z.object({ redirect: z.string() }),
                { method: 'POST', csrf: session.csrfToken, body: {} },
              );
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
              path="/account"
              element={<AccountPage session={session} />}
            />
            <Route
              path="/groups"
              element={
                session.user ? (
                  <GroupsPage session={session} />
                ) : (
                  <SignInRequired />
                )
              }
            />
            <Route
              path="/groups/:id"
              element={
                session.user ? (
                  <GroupPage session={session} />
                ) : (
                  <SignInRequired />
                )
              }
            />
            <Route
              path="/join/:token"
              element={
                session.user ? (
                  <JoinPage session={session} />
                ) : (
                  <SignInRequired />
                )
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        )}
      </div>
    );
  }
  return <Shell accountMode>{content}</Shell>;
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
