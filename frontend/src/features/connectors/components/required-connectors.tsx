import type { ConnectorProvider } from '@identityhub/contract';
import { useSuspenseQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { connectorQueries } from '../api';
import { connectorState } from '../connector-state';
import { MissingConnectorsAlert } from './missing-connectors-alert';

export interface RequiredConnectorsProps {
  needs: Partial<Record<ConnectorProvider, string>>;
  children: (ready: boolean) => ReactNode;
}

export function RequiredConnectors({ needs, children }: RequiredConnectorsProps) {
  const { data: connectors } = useSuspenseQuery(connectorQueries.all());
  const providers = Object.keys(needs) as ConnectorProvider[];
  const ready = providers.every((provider) => connectorState(connectors, provider) === 'connected');

  return (
    <>
      {ready ? null : <MissingConnectorsAlert connectors={connectors} needs={needs} />}
      {children(ready)}
    </>
  );
}
