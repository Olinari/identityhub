import type { ApiKeyDto, CreateApiKeyInput, CreateApiKeyResponse } from '@identityhub/contract';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const apiKeysKeys = {
  all: ['apiKeys'] as const,
  list: ['apiKeys', 'list'] as const,
};

export const apiKeysQueries = {
  list: () =>
    queryOptions({
      queryKey: apiKeysKeys.list,
      queryFn: async ({ signal }) => {
        const result = await api<{ apiKeys: ApiKeyDto[] }>('/api/api-keys', { signal });
        return result.apiKeys;
      },
    }),
};

export function useCreateApiKey() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateApiKeyInput) =>
      api<CreateApiKeyResponse>('/api/api-keys', { method: 'POST', body: input }),
    // Only the key's description is cached; the secret never enters the query cache.
    onSuccess: (response) => {
      client.setQueryData<ApiKeyDto[]>(apiKeysKeys.list, (current) =>
        current ? [response.apiKey, ...current] : current,
      );
    },
  });
}

export function useRevokeApiKey() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/api/api-keys/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: apiKeysKeys.list }),
  });
}
