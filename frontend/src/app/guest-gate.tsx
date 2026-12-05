import { useQueryClient } from '@tanstack/react-query';
import { Suspense, useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { clearProtectedCache, safeReturnPath, useSession, type LoginRedirectState } from '@/features/auth';
import { FullPageLoader } from './full-page-loader';

export function GuestGate() {
  const session = useSession();
  const location = useLocation();
  const client = useQueryClient();

  // While a logged-out screen shows, nothing from a previous session may remain in memory.
  useEffect(() => {
    if (!session) clearProtectedCache(client);
  }, [session, client]);

  if (session) {
    const state = location.state as LoginRedirectState | null;
    return <Navigate to={safeReturnPath(state?.from)} replace />;
  }

  return (
    <Suspense fallback={<FullPageLoader />}>
      <Outlet />
    </Suspense>
  );
}
