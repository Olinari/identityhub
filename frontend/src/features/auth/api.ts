import type { LoginInput, RegisterInput, SessionDto } from '@identityhub/contract';
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery, type QueryClient } from '@tanstack/react-query';
import { api, isApiError } from '@/lib/api';

export const authKeys = {
  session: ['auth', 'session'] as const,
  /** Set when a request found the session gone, so the login page can say why. */
  expired: ['auth', 'expired'] as const,
};

export const authQueries = {
  session: () =>
    queryOptions({
      queryKey: authKeys.session,
      queryFn: async ({ signal }): Promise<SessionDto | null> => {
        try {
          return await api<SessionDto>('/api/auth/me', { signal, skipUnauthorizedHandler: true });
        } catch (error) {
          if (isApiError(error) && error.status === 401) return null;
          throw error;
        }
      },
      staleTime: 5 * 60_000,
      retry: false,
    }),
};

export function useSession(): SessionDto | null {
  return useSuspenseQuery(authQueries.session()).data;
}

/** So one account's data can never be shown to the next person who logs in on the same browser. */
export function clearProtectedCache(client: QueryClient): void {
  client.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' });
}

export function markSessionExpired(client: QueryClient): void {
  client.setQueryData(authKeys.expired, true);
  client.setQueryData(authKeys.session, null);
}

function startSession(client: QueryClient, session: SessionDto): void {
  clearProtectedCache(client);
  client.setQueryData(authKeys.expired, false);
  client.setQueryData(authKeys.session, session);
}

export function useLogin() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => api<SessionDto>('/api/auth/login', { method: 'POST', body: input }),
    onSuccess: (session) => startSession(client, session),
  });
}

export function useRegister() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => api<SessionDto>('/api/auth/register', { method: 'POST', body: input }),
    onSuccess: (session) => startSession(client, session),
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/api/auth/logout', { method: 'POST' }),
    onSuccess: () => {
      client.setQueryData(authKeys.expired, false);
      client.setQueryData(authKeys.session, null);
      clearProtectedCache(client);
    },
  });
}
