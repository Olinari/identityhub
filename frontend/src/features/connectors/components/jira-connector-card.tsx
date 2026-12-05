import { useSuspenseQuery } from '@tanstack/react-query';
import { JiraIcon } from '@/components/icons/vendor';
import { connectorQueries } from '../api';
import { ConnectJiraForm } from './connect-jira-form';
import { ConnectorCard } from './connector-card';

export function JiraConnectorCard() {
  const { data: connection } = useSuspenseQuery(connectorQueries.one('jira'));

  return (
    <ConnectorCard
      provider="jira"
      name="Jira"
      icon={<JiraIcon className="size-4 text-primary" />}
      description="The Jira Cloud site this workspace creates tickets in."
      connection={connection}
      details={(jira) => (
        <>
          <dt className="text-muted-foreground">Site</dt>
          <dd className="break-all">
            <a href={jira.siteUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {jira.siteUrl.replace(/^https:\/\//, '')} <span className="sr-only">(opens in a new tab)</span>
            </a>
          </dd>
          <dt className="text-muted-foreground">Connected as</dt>
          <dd className="break-all">
            {jira.displayName} <span className="text-muted-foreground">({jira.accountEmail})</span>
          </dd>
        </>
      )}
      renderForm={({ reconnecting }) => (
        <ConnectJiraForm
          defaults={reconnecting ? { siteUrl: reconnecting.siteUrl, email: reconnecting.accountEmail } : undefined}
          submitLabel={reconnecting ? 'Reconnect Jira' : undefined}
        />
      )}
      invalidHint="The API token was probably revoked or has expired. Enter a new token to reconnect."
      disconnectDescription="The stored API token is deleted. New tickets, including ones requested with API keys and by the blog digest, can't be created until you connect again. Tickets already in Jira are not affected."
    />
  );
}
