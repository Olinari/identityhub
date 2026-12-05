import type { ConnectorProvider, ConnectorsDto } from '@identityhub/contract';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const connectorKeys = {
  all: ['connectors'] as const,
};

export const connectorQueries = {
  all: () =>
    queryOptions({
      queryKey: connectorKeys.all,
      queryFn: ({ signal }) => api<ConnectorsDto>('/api/connectors', { signal }),
    }),
  one: <P extends ConnectorProvider>(provider: P) =>
    queryOptions({ ...connectorQueries.all(), select: (connectors: ConnectorsDto) => connectors[provider] }),
};

/** Errors that mean the cached connection status is out of date. */
export const CONNECTION_ERROR_CODES: ReadonlyMap<string, ConnectorProvider> = new Map<string, ConnectorProvider>([
  ['jira_not_connected', 'jira'],
  ['jira_credentials_invalid', 'jira'],
  ['anthropic_not_connected', 'anthropic'],
  ['anthropic_credentials_invalid', 'anthropic'],
]);

/** After a connection changes, data cached under the service's name may belong to another account. */
function forgetDataFrom(client: ReturnType<typeof useQueryClient>, provider: ConnectorProvider) {
  client.removeQueries({ queryKey: [provider] });
}

export function useConnect<P extends ConnectorProvider>(provider: P) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: object) =>
      api<ConnectorsDto[P]>(`/api/connectors/${provider}`, { method: 'PUT', body: input }),
    onSuccess: (connection) => {
      client.setQueryData<ConnectorsDto>(connectorKeys.all, (all) => (all ? { ...all, [provider]: connection } : all));
      forgetDataFrom(client, provider);
    },
  });
}

export function useDisconnect(provider: ConnectorProvider) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>(`/api/connectors/${provider}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.setQueryData<ConnectorsDto>(connectorKeys.all, (all) =>
        all ? { ...all, [provider]: { connected: false } } : all,
      );
      forgetDataFrom(client, provider);
    },
  });
}
