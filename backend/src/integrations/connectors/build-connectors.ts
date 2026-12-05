import type { Config } from '../../config';
import type { AnthropicApiFactory } from '../anthropic/anthropic-api';
import { createAnthropicConnector } from './anthropic-connector';
import type { ConnectorRegistry } from './connector';
import { createJiraConnector } from './jira-connector';

export function buildConnectors(config: Config, anthropic: AnthropicApiFactory): ConnectorRegistry {
  return {
    jira: createJiraConnector({ timeoutMs: config.jiraTimeoutMs }),
    anthropic: createAnthropicConnector(anthropic),
  };
}
