import type {
  AnthropicConnectionDto,
  ConnectAnthropicInput,
  ConnectionBase,
  ConnectJiraInput,
  ConnectorProvider,
  JiraConnectionDto,
} from '@identityhub/contract';
import type { z } from 'zod';
import type { AnthropicApi } from '../anthropic/anthropic-api';
import type { JiraClient } from '../jira/jira-client';
import type { AppError } from '../../errors/app-error';

type Connected<Dto> = Extract<Dto, { connected: true }>;

export interface JiraSettings {
  siteUrl: string;
  accountEmail: string;
  displayName: string;
}

export interface AnthropicSettings {
  keyHint: string;
}

/** Adding a service means one entry here and one Connector. */
export interface ConnectorTypes {
  jira: {
    input: ConnectJiraInput;
    settings: JiraSettings;
    client: JiraClient;
    context: { projectKey?: string };
    dto: JiraConnectionDto;
  };
  anthropic: {
    input: ConnectAnthropicInput;
    settings: AnthropicSettings;
    client: AnthropicApi;
    context: Record<string, never>;
    dto: AnthropicConnectionDto;
  };
}

export interface Connector<P extends ConnectorProvider> {
  readonly provider: P;
  /** From the contract, so the form and the server check the same rules. */
  readonly inputSchema: z.ZodType<ConnectorTypes[P]['input'], z.ZodTypeDef, unknown>;
  /** Parsed on every read, so a malformed row fails loudly. */
  readonly settingsSchema: z.ZodType<ConnectorTypes[P]['settings']>;
  /** Throws an AppError naming the connect-form field to fix. */
  verify(input: ConnectorTypes[P]['input']): Promise<{ settings: ConnectorTypes[P]['settings']; secret: string }>;
  client(settings: ConnectorTypes[P]['settings'], secret: string): ConnectorTypes[P]['client'];
  rejectsCredential(error: unknown): boolean;
  /** Errors that aren't the service's are returned unchanged. */
  toAppError(error: unknown, context: ConnectorTypes[P]['context']): unknown;
  notConnected(): AppError;
  credentialInvalid(): AppError;
  /** Never the secret. */
  describe(base: ConnectionBase, settings: ConnectorTypes[P]['settings']): Connected<ConnectorTypes[P]['dto']>;
}

export type ConnectorRegistry = { [P in ConnectorProvider]: Connector<P> };
