import { QueryErrorResetBoundary } from '@tanstack/react-query';
import { Suspense, type ReactNode } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { ErrorFallback } from './error-fallback';

export interface AsyncBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
  errorTitle?: string;
  errorFallback?: (props: { error: unknown; retry: () => void }) => ReactNode;
  resetKeys?: unknown[];
}

/** Wired to React Query's reset, so "Try again" refetches instead of re-throwing the cached error. */
export function AsyncBoundary({ fallback, children, errorTitle, errorFallback, resetKeys }: AsyncBoundaryProps) {
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <ErrorBoundary
          onReset={reset}
          resetKeys={resetKeys}
          fallbackRender={({ error, resetErrorBoundary }) =>
            errorFallback ? (
              errorFallback({ error, retry: resetErrorBoundary })
            ) : (
              <ErrorFallback error={error} onRetry={resetErrorBoundary} title={errorTitle} />
            )
          }
        >
          <Suspense fallback={fallback}>{children}</Suspense>
        </ErrorBoundary>
      )}
    </QueryErrorResetBoundary>
  );
}
