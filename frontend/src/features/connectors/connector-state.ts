import type { ConnectorProvider, ConnectorsDto } from '@identityhub/contract';

export type ConnectorState = 'connected' | 'not connected' | 'needs reconnecting';

export function connectorState(connectors: ConnectorsDto, provider: ConnectorProvider): ConnectorState {
  const connection = connectors[provider];
  if (!connection.connected) return 'not connected';
  return connection.status === 'active' ? 'connected' : 'needs reconnecting';
}
