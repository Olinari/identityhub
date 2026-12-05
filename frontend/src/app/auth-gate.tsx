import { useQueryClient } from '@tanstack/react-query';
import { Suspense } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { authKeys, useSession, type LoginRedirectState } from '@/features/auth';
import { AppShell } from './app-shell';
import { PageSkeleton } from './page-skeleton';

/** The single place that sends the user to login: on first load, after logout, and when the session expires. */
export function AuthGate() {
  const session = useSession();
  const location = useLocation();
  const client = useQueryClient();

  if (!session) {
    const state: LoginRedirectState = {
      from: `${location.pathname}${location.search}`,
      expired: client.getQueryData(authKeys.expired) === true,
    };
    return <Navigate to="/login" replace state={state} />;
  }

  return (
    <AppShell session={session}>
      {/* Pages are lazy-loaded; this covers the moment their code is fetched. */}
      <Suspense fallback={<PageSkeleton />}>
        <Outlet />
      </Suspense>
    </AppShell>
  );
}
