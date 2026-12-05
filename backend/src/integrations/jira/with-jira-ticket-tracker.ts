import type { WithTicketTracker } from '../../domain/ticket-tracker';
import type { Clock } from '../../infrastructure/clock';
import type { ConnectionService } from '../../services/connection-service';
import { CreateSetupCache } from './create-setup-cache';
import { JiraTicketTracker } from './jira-ticket-tracker';

/** The workspace's Jira as a TicketTracker. How each project creates issues is cached across requests. */
export function withJiraTicketTracker(connections: ConnectionService, clock: Clock): WithTicketTracker {
  const setups = new CreateSetupCache(clock);
  return (tenantId, projectKey, fn) =>
    connections.withClient(
      tenantId,
      'jira',
      (client, settings) => fn(new JiraTicketTracker(client, settings, setups, tenantId)),
      { projectKey },
    );
}
