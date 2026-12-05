import type { FindingOwner, FindingSource, FindingType, JiraStatus, Severity } from '@identityhub/contract';

/** `creating`: Jira not answered yet. `unknown`: Jira never answered, so the ticket may or may not exist. */
export type FindingState = 'creating' | 'created' | 'unknown';

export interface FindingRecord {
  id: string;
  tenantId: string;
  projectKey: string;
  state: FindingState;
  stateChangedAt: string;
  issueKey: string | null;
  issueUrl: string | null;
  title: string;
  identity: string | null;
  findingType: FindingType;
  severity: Severity;
  fingerprint: string | null;
  active: boolean;
  occurrenceCount: number;
  lastSeenAt: string;
  lastCommentedAt: string | null;
  previousIssueKey: string | null;
  /** Null when no owner was given, or when the ticket was found by its label after a lost answer. */
  owner: { name: string; assigned: boolean } | null;
  status: JiraStatus | null;
  statusCheckedAt: string | null;
  source: FindingSource;
  idempotencyKey: string | null;
  requestHash: string | null;
  createdAt: string;
}

export type CreatedFindingRecord = FindingRecord & { state: 'created'; issueKey: string; issueUrl: string };

export function isCreated(record: FindingRecord): record is CreatedFindingRecord {
  return record.state === 'created' && record.issueKey !== null && record.issueUrl !== null;
}

export interface NewReservation {
  id: string;
  projectKey: string;
  title: string;
  identity: string | null;
  findingType: FindingType;
  severity: Severity;
  fingerprint: string | null;
  previousIssueKey: string | null;
  source: FindingSource;
  createdByUserId: string | null;
  createdByApiKeyId: string | null;
  idempotencyKey: string | null;
  requestHash: string;
  createdAt: string;
}

export interface MaskedFinding {
  projectKey: string;
  title: string;
  description: string;
  identity: string | null;
  findingType: FindingType;
  severity: Severity;
  owner: FindingOwner | null;
  requestHash: string;
}
