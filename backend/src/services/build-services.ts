import type { AppDeps } from '../app';
import { systemClock } from '../infrastructure/clock';
import { createAnthropicApi } from '../integrations/anthropic/anthropic-api';
import { createBlogSource } from '../integrations/blog/blog-source';
import { buildConnectors } from '../integrations/connectors/build-connectors';
import { withJiraTicketTracker } from '../integrations/jira/with-jira-ticket-tracker';
import { buildRepositories } from '../repositories/build-repositories';
import { ApiKeyService } from './api-key-service';
import { AuthService } from './auth-service';
import { ConnectionService } from './connection-service';
import { DigestService, type DigestLog } from './digest/digest-service';
import { FindingService } from './findings/finding-service';
import { ProjectService } from './project-service';

export interface Services {
  auth: AuthService;
  connections: ConnectionService;
  findings: FindingService;
  projects: ProjectService;
  apiKeys: ApiKeyService;
  digest: DigestService;
}

export function buildServices(deps: AppDeps, log: DigestLog): Services {
  const { config } = deps;
  const clock = deps.clock ?? systemClock;

  const repositories = buildRepositories(deps.db);
  // Each workspace connects its own Anthropic key; the server has none.
  const connectors = buildConnectors(config, createAnthropicApi(config.digest.model));
  const connections = new ConnectionService(repositories.connections, connectors, config, clock);
  const tracker = withJiraTicketTracker(connections, clock);
  const findings = new FindingService(repositories.findings, tracker, config, clock);

  return {
    auth: new AuthService(repositories.users, repositories.sessions, config, clock),
    connections,
    findings,
    projects: new ProjectService(tracker),
    apiKeys: new ApiKeyService(repositories.apiKeys, repositories.apiKeyLookup, clock),
    digest: new DigestService(
      repositories.digestSettings,
      repositories.digestSchedule,
      repositories.digestSummaries,
      findings,
      connections,
      tracker,
      createBlogSource(config.digest.blogUrl),
      config,
      clock,
      log,
    ),
  };
}
