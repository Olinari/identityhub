import type { ConnectorsDto } from '@identityhub/contract';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { authKeys, markSessionExpired } from '@/features/auth';
import { CONNECTION_ERROR_CODES, connectorKeys } from '@/features/connectors';
import { isApiError, setUnauthorizedHandler } from '@/lib/api';
import { createQueryClient } from '@/lib/query-client';

/** Wires app-wide reactions: a 401 expires the session; a connection error refetches the connectors. */
export function createAppQueryClient(options: { retry?: boolean } = {}): QueryClient {
  const client = createQueryClient({
    retry: options.retry,
    onError: (error, queryClient) => {
      const provider = isApiError(error) ? CONNECTION_ERROR_CODES.get(error.code) : undefined;
      if (!provider) return;
      const cached = queryClient.getQueryData<ConnectorsDto>(connectorKeys.all)?.[provider];
      // Only when the cache still claims a working connection, so this cannot loop.
      if (cached?.connected && cached.status === 'active') {
        void queryClient.invalidateQueries({ queryKey: connectorKeys.all });
      }
    },
  });
  // Set from outside React and read once by AuthGate; it must not be garbage-collected in between.
  client.setQueryDefaults(authKeys.expired, { gcTime: Infinity });
  setUnauthorizedHandler(() => markSessionExpired(client));
  return client;
}

export function AppProviders({ client, children }: { client: QueryClient; children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
