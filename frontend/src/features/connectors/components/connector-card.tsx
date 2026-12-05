import type { ConnectionBase, ConnectorProvider } from '@identityhub/contract';
import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConnectedSummary } from './connected-summary';
import { RejectedCredentialsAlert } from './rejected-credentials-alert';

export interface ConnectorCardProps<C extends ConnectionBase> {
  provider: ConnectorProvider;
  name: string;
  icon: ReactNode;
  description: ReactNode;
  connection: { connected: false } | C;
  /** The service's own <dt>/<dd> rows in the summary. */
  details: (connection: C) => ReactNode;
  renderForm: (props: { reconnecting?: C }) => ReactNode;
  invalidHint: string;
  disconnectDescription: string;
}

export function ConnectorCard<C extends ConnectionBase>({
  provider,
  name,
  icon,
  description,
  connection,
  details,
  renderForm,
  invalidHint,
  disconnectDescription,
}: ConnectorCardProps<C>) {
  const titleId = `connector-${provider}-title`;
  const summary = connection.connected ? (
    <ConnectedSummary
      provider={provider}
      name={name}
      connection={connection}
      details={details}
      disconnectDescription={disconnectDescription}
    />
  ) : null;

  return (
    <Card aria-labelledby={titleId}>
      <CardHeader>
        <CardTitle id={titleId} className="flex items-center gap-2">
          {icon}
          {name}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {!connection.connected ? (
          renderForm({})
        ) : connection.status === 'active' ? (
          summary
        ) : (
          <>
            <RejectedCredentialsAlert name={name} hint={invalidHint} />
            {summary}
            {/* Keyed so the form starts fresh whenever the stored connection changes. */}
            <div key={connection.verifiedAt}>{renderForm({ reconnecting: connection })}</div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
