// Bound to one workspace; no method takes a tenant id.
import type {
  FindingSortField,
  FindingSource,
  FindingType,
  JiraStatus,
  JiraStatusCategory,
  Severity,
  SortOrder,
} from '@identityhub/contract';
import type { Db } from '../../infrastructure/db/database';
import type { CreatedFindingRecord, FindingRecord, FindingState, NewReservation } from '../../domain/finding-record';

const COLUMNS = `id, tenant_id, project_key, state, state_changed_at, issue_key, issue_url, title, identity,
  finding_type, severity, fingerprint, active, occurrence_count, last_seen_at, last_commented_at,
  previous_issue_key, owner_name, owner_assigned, jira_status_name, jira_status_category, status_checked_at, source,
  idempotency_key, request_hash, created_at`;

/** A fixed table, never built from request text, so a sort parameter can't become SQL. */
const SORT_EXPRESSIONS: Record<FindingSortField, string> = {
  created: 'created_at',
  severity: `CASE severity WHEN 'low' THEN 1 WHEN 'medium' THEN 2 WHEN 'high' THEN 3 WHEN 'critical' THEN 4 ELSE 0 END`,
  status: `CASE jira_status_category WHEN 'todo' THEN 1 WHEN 'in_progress' THEN 2 WHEN 'done' THEN 3 WHEN 'deleted' THEN 4 ELSE 5 END`,
};

function toRecord(row: Record<string, unknown>): FindingRecord {
  const text = (value: unknown) => (value === null || value === undefined ? null : String(value));
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    projectKey: String(row.project_key),
    state: String(row.state) as FindingState,
    stateChangedAt: String(row.state_changed_at),
    issueKey: text(row.issue_key),
    issueUrl: text(row.issue_url),
    title: String(row.title),
    identity: text(row.identity),
    findingType: String(row.finding_type) as FindingType,
    severity: String(row.severity) as Severity,
    fingerprint: text(row.fingerprint),
    active: Number(row.active) === 1,
    occurrenceCount: Number(row.occurrence_count),
    lastSeenAt: String(row.last_seen_at),
    lastCommentedAt: text(row.last_commented_at),
    previousIssueKey: text(row.previous_issue_key),
    owner:
      row.owner_name === null || row.owner_name === undefined
        ? null
        : { name: String(row.owner_name), assigned: Number(row.owner_assigned) === 1 },
    status:
      row.jira_status_name === null || row.jira_status_name === undefined
        ? null
        : { name: String(row.jira_status_name), category: String(row.jira_status_category) as JiraStatusCategory },
    statusCheckedAt: text(row.status_checked_at),
    source: String(row.source) as FindingSource,
    idempotencyKey: text(row.idempotency_key),
    requestHash: text(row.request_hash),
    createdAt: String(row.created_at),
  };
}

export class FindingRepository {
  constructor(
    private readonly db: Db,
    private readonly tenantId: string,
  ) {}

  /** Undefined if a unique index already holds this Idempotency-Key or active fingerprint. */
  reserve(finding: NewReservation): FindingRecord | undefined {
    const { changes } = this.db
      .prepare(
        `INSERT INTO findings
           (id, tenant_id, project_key, state, state_changed_at, title, identity, finding_type, severity,
            fingerprint, active, occurrence_count, last_seen_at, previous_issue_key, source,
            created_by_user_id, created_by_api_key_id, idempotency_key, request_hash, created_at)
         VALUES (?, ?, ?, 'creating', ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT DO NOTHING`,
      )
      .run(
        finding.id,
        this.tenantId,
        finding.projectKey,
        finding.createdAt,
        finding.title,
        finding.identity,
        finding.findingType,
        finding.severity,
        finding.fingerprint,
        finding.createdAt,
        finding.previousIssueKey,
        finding.source,
        finding.createdByUserId,
        finding.createdByApiKeyId,
        finding.idempotencyKey,
        finding.requestHash,
        finding.createdAt,
      );
    return changes === 0 ? undefined : this.getById(finding.id);
  }

  confirm(
    id: string,
    input: {
      issueKey: string;
      issueUrl: string;
      status: JiraStatus | null;
      title?: string;
      owner?: { name: string; assigned: boolean } | null;
      now: string;
    },
  ): CreatedFindingRecord {
    this.db
      .prepare(
        `UPDATE findings
            SET state = 'created', state_changed_at = ?, issue_key = ?, issue_url = ?,
                jira_status_name = ?, jira_status_category = ?, status_checked_at = ?, title = COALESCE(?, title),
                owner_name = COALESCE(?, owner_name), owner_assigned = COALESCE(?, owner_assigned)
          WHERE tenant_id = ? AND id = ?`,
      )
      .run(
        input.now,
        input.issueKey,
        input.issueUrl,
        input.status?.name ?? null,
        input.status?.category ?? null,
        input.status ? input.now : null,
        input.title ?? null,
        input.owner?.name ?? null,
        input.owner ? (input.owner.assigned ? 1 : 0) : null,
        this.tenantId,
        id,
      );
    return this.getById(id) as CreatedFindingRecord;
  }

  markUnknown(id: string, now: string): void {
    this.db
      .prepare(`UPDATE findings SET state = 'unknown', state_changed_at = ? WHERE tenant_id = ? AND id = ? AND state != 'created'`)
      .run(now, this.tenantId, id);
  }

  /** Frees the idempotency key and fingerprint. Never removes a confirmed ticket. */
  release(id: string): void {
    this.db
      .prepare(`DELETE FROM findings WHERE tenant_id = ? AND id = ? AND state != 'created'`)
      .run(this.tenantId, id);
  }

  /** Also rows left `creating` past `creatingBefore`: the process crashed mid-create. */
  listUnresolved(projectKey: string, creatingBefore: string, limit: number): FindingRecord[] {
    return this.db
      .prepare(
        `SELECT ${COLUMNS} FROM findings
          WHERE tenant_id = ? AND project_key = ?
            AND (state = 'unknown' OR (state = 'creating' AND state_changed_at < ?))
          ORDER BY created_at DESC
          LIMIT ?`,
      )
      .all(this.tenantId, projectKey, creatingBefore, limit)
      .map(toRecord);
  }

  getById(id: string): FindingRecord | undefined {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM findings WHERE tenant_id = ? AND id = ?`)
      .get(this.tenantId, id);
    return row ? toRecord(row) : undefined;
  }

  count(projectKey: string): number {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS total FROM findings WHERE tenant_id = ? AND project_key = ? AND state = 'created'`)
      .get(this.tenantId, projectKey);
    return Number(row?.total ?? 0);
  }

  listPage(
    projectKey: string,
    options: { page: number; pageSize: number; sort: FindingSortField; order: SortOrder },
  ): CreatedFindingRecord[] {
    const direction = options.order === 'asc' ? 'ASC' : 'DESC';
    return this.db
      .prepare(
        `SELECT ${COLUMNS} FROM findings
          WHERE tenant_id = ? AND project_key = ? AND state = 'created'
          ORDER BY ${SORT_EXPRESSIONS[options.sort]} ${direction}, created_at DESC, rowid DESC
          LIMIT ? OFFSET ?`,
      )
      .all(this.tenantId, projectKey, options.pageSize, (options.page - 1) * options.pageSize)
      .map(toRecord) as CreatedFindingRecord[];
  }

  /** Any state: a retry must find an unconfirmed attempt too. */
  findByIdempotencyKey(idempotencyKey: string): FindingRecord | undefined {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM findings WHERE tenant_id = ? AND idempotency_key = ?`)
      .get(this.tenantId, idempotencyKey);
    return row ? toRecord(row) : undefined;
  }

  /** Any state: a repeat report must find an unconfirmed attempt too. */
  findActiveByFingerprint(fingerprint: string): FindingRecord | undefined {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM findings WHERE tenant_id = ? AND fingerprint = ? AND active = 1`)
      .get(this.tenantId, fingerprint);
    return row ? toRecord(row) : undefined;
  }

  recordRepeat(id: string, input: { now: string; commented: boolean }): CreatedFindingRecord {
    this.db
      .prepare(
        `UPDATE findings
            SET occurrence_count = occurrence_count + 1,
                last_seen_at = ?,
                last_commented_at = CASE WHEN ? = 1 THEN ? ELSE last_commented_at END
          WHERE tenant_id = ? AND id = ?`,
      )
      .run(input.now, input.commented ? 1 : 0, input.now, this.tenantId, id);
    return this.getById(id) as CreatedFindingRecord;
  }

  recordTicketState(
    id: string,
    input: { status: JiraStatus; title?: string; checkedAt: string },
  ): void {
    this.db
      .prepare(
        `UPDATE findings
            SET jira_status_name = ?, jira_status_category = ?, status_checked_at = ?, title = COALESCE(?, title)
          WHERE tenant_id = ? AND id = ?`,
      )
      .run(input.status.name, input.status.category, input.checkedAt, input.title ?? null, this.tenantId, id);
  }

  deactivate(id: string): void {
    this.db.prepare('UPDATE findings SET active = 0 WHERE tenant_id = ? AND id = ?').run(this.tenantId, id);
  }
}
