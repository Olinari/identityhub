import type { ApiKeyScope, FindingSortField, FindingType, Severity, SortOrder } from './schemas';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
}

export interface SessionDto {
  user: { id: string; email: string };
  tenant: { id: string; name: string };
}

/** The credential itself never leaves the server. */
export interface ConnectionBase {
  connected: true;
  /** "invalid": the service rejected the stored credential; the user must reconnect. */
  status: 'active' | 'invalid';
  verifiedAt: string;
}

export type JiraConnectionDto =
  | { connected: false }
  | (ConnectionBase & {
      siteUrl: string;
      accountEmail: string;
      displayName: string;
    });

export type AnthropicConnectionDto =
  | { connected: false }
  | (ConnectionBase & {
      /** The key's last four characters. */
      keyHint: string;
    });

export interface ConnectorsDto {
  jira: JiraConnectionDto;
  anthropic: AnthropicConnectionDto;
}

export interface ProjectDto {
  id: string;
  key: string;
  name: string;
}

/** Someone a ticket in a project can be assigned to. */
export interface PersonDto {
  accountId: string;
  name: string;
}

/** Jira's own categories, plus "deleted" for an issue that no longer exists. */
export type JiraStatusCategory = 'todo' | 'in_progress' | 'done' | 'deleted';

export interface JiraStatus {
  /** As the Jira project calls it, e.g. "In Review". */
  name: string;
  category: JiraStatusCategory;
}

export interface FindingDto {
  id: string;
  projectKey: string;
  issueKey: string;
  issueUrl: string;
  title: string;
  identity: string | null;
  findingType: FindingType;
  severity: Severity;
  /** null if it has never been read from Jira. */
  status: JiraStatus | null;
  statusCheckedAt: string | null;
  /** Reports while the ticket was open. */
  occurrenceCount: number;
  lastSeenAt: string;
  source: FindingSource;
  /** Null when no owner was given. `assigned` is false when Jira couldn't assign them. */
  owner: { name: string; assigned: boolean } | null;
  createdAt: string;
}

export type FindingSource = 'ui' | 'api' | 'digest';

export interface FindingListResponse {
  findings: FindingDto[];
  /** Across all pages. */
  total: number;
  page: number;
  pageSize: number;
  sort: FindingSortField;
  order: SortOrder;
  /** Jira couldn't be asked: the list is still complete, only the status column may be out of date. */
  statusStale: boolean;
  statusStaleReason: string | null;
}

export interface FindingResponse {
  finding: FindingDto;
  /** Jira couldn't be asked; the finding shows the last known status. */
  statusStale: boolean;
  statusStaleReason: string | null;
}

export interface Redaction {
  type: string;
  label: string;
  field: 'title' | 'description' | 'identity';
  count: number;
}

export interface CreateFindingResponse {
  finding: FindingDto;
  /** An open ticket already existed for this identity and finding type. */
  deduplicated: boolean;
  /** The same Idempotency-Key and request was already processed. */
  replayed: boolean;
  /** Only meaningful when deduplicated. */
  commentAdded: boolean;
  redactions: Redaction[];
}

export interface DigestRunDto {
  at: string;
  /** already_filed: the newest post already had a ticket. */
  outcome: 'filed' | 'already_filed' | 'failed';
  postTitle: string | null;
  postUrl: string | null;
  issueKey: string | null;
  issueUrl: string | null;
  error: string | null;
}

export interface DigestSettingsDto {
  enabled: boolean;
  projectKey: string | null;
  /** null: no schedule, only "Check now" runs it. */
  intervalHours: number | null;
  lastRun: DigestRunDto | null;
}

export interface ApiKeyDto {
  id: string;
  name: string;
  /** Safe to display. */
  prefix: string;
  scopes: ApiKeyScope[];
  /** null means every project. */
  allowedProjects: string[] | null;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export interface CreateApiKeyResponse {
  apiKey: ApiKeyDto;
  /** Returned once, never stored, never shown again. */
  secret: string;
}
