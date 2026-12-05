import type { FindingDto } from '@identityhub/contract';
import type { CreatedFindingRecord } from '../../domain/finding-record';

/** Fields are listed one by one so internal ones (tenant, fingerprint, idempotency key) never leave. */
export function toPublicFinding(record: CreatedFindingRecord): FindingDto {
  return {
    id: record.id,
    projectKey: record.projectKey,
    issueKey: record.issueKey,
    issueUrl: record.issueUrl,
    title: record.title,
    identity: record.identity,
    findingType: record.findingType,
    severity: record.severity,
    status: record.status,
    statusCheckedAt: record.statusCheckedAt,
    occurrenceCount: record.occurrenceCount,
    lastSeenAt: record.lastSeenAt,
    source: record.source,
    createdAt: record.createdAt,
  };
}
