import { lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AsyncBoundary } from '@/components/async-boundary';
import { ErrorFallback } from '@/components/error-fallback';
import { AuthGate } from './auth-gate';
import { FullPageLoader } from './full-page-loader';
import { GuestGate } from './guest-gate';

const LoginPage = lazy(() => import('@/pages/login-page'));
const RegisterPage = lazy(() => import('@/pages/register-page'));
const TicketsPage = lazy(() => import('@/pages/tickets-page'));
const DigestPage = lazy(() => import('@/pages/digest-page'));
const ConnectorsPage = lazy(() => import('@/pages/connectors-page'));
const SettingsPage = lazy(() => import('@/pages/settings-page'));

export function AppRoutes() {
  return (
    <AsyncBoundary
      fallback={<FullPageLoader />}
      errorFallback={({ error, retry }) => (
        <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
          <ErrorFallback error={error} onRetry={retry} title="Couldn't start IdentityHub" />
        </div>
      )}
    >
      <Routes>
        <Route element={<GuestGate />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<AuthGate />}>
          <Route index element={<TicketsPage />} />
          <Route path="/digest" element={<DigestPage />} />
          <Route path="/connectors" element={<ConnectorsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AsyncBoundary>
  );
}
