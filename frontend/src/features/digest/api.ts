import type { DigestSettingsDto, UpdateDigestSettingsInput } from '@identityhub/contract';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const digestKeys = {
  settings: ['digest', 'settings'] as const,
};

export const digestQueries = {
  settings: () =>
    queryOptions({
      queryKey: digestKeys.settings,
      queryFn: ({ signal }) => api<DigestSettingsDto>('/api/digest', { signal }),
    }),
};

export function useUpdateDigestSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateDigestSettingsInput) =>
      api<DigestSettingsDto>('/api/digest', { method: 'PUT', body: input }),
    onSuccess: (settings) => client.setQueryData(digestKeys.settings, settings),
  });
}

export function useRunDigest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<DigestSettingsDto>('/api/digest/run', { method: 'POST' }),
    onSuccess: (settings) => client.setQueryData(digestKeys.settings, settings),
  });
}
