import { useSuspenseQuery } from '@tanstack/react-query';
import { Plug, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { connectorQueries } from '../api';

export interface JiraConnectionGateProps {
  /** `usable` is false when Jira rejected the stored token. */
  children: (state: { usable: boolean }) => ReactNode;
}

export function JiraConnectionGate({ children }: JiraConnectionGateProps) {
  const { data: connection } = useSuspenseQuery(connectorQueries.one('jira'));

  if (!connection.connected) {
    return (
      <Card>
        <EmptyState
          className="py-12"
          icon={<Plug />}
          title="Connect Jira to start reporting findings"
          description="IdentityHub creates tickets in your own Jira site. Connect it once, then choose a project for each finding."
          action={
            <Button asChild>
              <Link to="/connectors">Connect Jira</Link>
            </Button>
          }
        />
      </Card>
    );
  }

  const usable = connection.status === 'active';

  return (
    <>
      {usable ? null : (
        <Alert variant="warning" role="alert">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>Jira rejected the saved credentials</AlertTitle>
          <AlertDescription>
            New tickets can't be created until the connection is fixed. <Link to="/connectors">Reconnect Jira</Link>
          </AlertDescription>
        </Alert>
      )}
      {children({ usable })}
    </>
  );
}
