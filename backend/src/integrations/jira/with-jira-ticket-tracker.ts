import type { WithTicketTracker } from '../../domain/ticket-tracker';
import type { Clock } from '../../infrastructure/clock';
import type { ConnectionService } from '../../services/connection-service';
import { IssueTypeCache } from './issue-type-cache';
import { JiraTicketTracker } from './jira-ticket-tracker';

/** The workspace's Jira as a TicketTracker. The issue-type cache is shared across requests. */
export function withJiraTicketTracker(connections: ConnectionService, clock: Clock): WithTicketTracker {
  const issueTypes = new IssueTypeCache(clock);
  return (tenantId, projectKey, fn) =>
    connections.withClient(
      tenantId,
      'jira',
      (client, settings) => fn(new JiraTicketTracker(client, settings, issueTypes, tenantId)),
      { projectKey },
    );
}
