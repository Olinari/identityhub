import type { ConnectorProvider, ConnectorsDto } from '@identityhub/contract';
import { Plug } from 'lucide-react';
import { Link } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { connectorState } from '../connector-state';
import { ConnectorStateIcon } from './connector-state-icon';

const NAMES: Record<ConnectorProvider, string> = { jira: 'Jira', anthropic: 'Anthropic' };

export interface MissingConnectorsAlertProps {
  connectors: ConnectorsDto;
  needs: Partial<Record<ConnectorProvider, string>>;
}

export function MissingConnectorsAlert({ connectors, needs }: MissingConnectorsAlertProps) {
  const providers = Object.keys(needs) as ConnectorProvider[];

  return (
    <Alert variant="warning" role="status">
      <Plug aria-hidden="true" />
      <AlertTitle>Connect what this needs first</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <ul className="flex flex-col gap-1">
          {providers.map((provider) => {
            const state = connectorState(connectors, provider);
            return (
              <li key={provider} className="flex items-center gap-2">
                <ConnectorStateIcon state={state} />
                <span>
                  <span className="font-medium">{NAMES[provider]}</span> {needs[provider]}: {state}
                </span>
              </li>
            );
          })}
        </ul>
        <Button asChild size="sm" variant="outline" className="self-start">
          <Link to="/connectors">Go to Connectors</Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
