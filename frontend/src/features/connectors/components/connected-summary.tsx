import type { ConnectionBase, ConnectorProvider } from '@identityhub/contract';
import type { ReactNode } from 'react';
import { formatDateTime } from '@/lib/format';
import { ConnectionStatusBadge } from './connection-status-badge';
import { DisconnectButton } from './disconnect-button';

export interface ConnectedSummaryProps<C extends ConnectionBase> {
  provider: ConnectorProvider;
  name: string;
  connection: C;
  details: (connection: C) => ReactNode;
  disconnectDescription: string;
}

export function ConnectedSummary<C extends ConnectionBase>({
  provider,
  name,
  connection,
  details,
  disconnectDescription,
}: ConnectedSummaryProps<C>) {
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted-foreground">Status</dt>
        <dd>
          <ConnectionStatusBadge active={connection.status === 'active'} />
        </dd>
        {details(connection)}
        <dt className="text-muted-foreground">Last verified</dt>
        <dd>
          <time dateTime={connection.verifiedAt}>{formatDateTime(connection.verifiedAt)}</time>
        </dd>
      </dl>
      <DisconnectButton provider={provider} name={name} description={disconnectDescription} />
    </div>
  );
}
