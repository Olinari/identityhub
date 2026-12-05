import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { isApiError } from './api';

export interface QueryClientOptions {
  onError?: (error: unknown, client: QueryClient) => void;
  retry?: boolean;
}

export function createQueryClient(options: QueryClientOptions = {}): QueryClient {
  const allowRetry = options.retry ?? true;
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: (error) => options.onError?.(error, client) }),
    mutationCache: new MutationCache({ onError: (error) => options.onError?.(error, client) }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // A 4xx answer won't change on retry.
        retry: (failureCount, error) => {
          if (!allowRetry) return false;
          const transient = !isApiError(error) || error.status === 0 || error.status >= 500;
          return transient && failureCount < 1;
        },
      },
      mutations: { retry: false },
    },
  });
  return client;
}
