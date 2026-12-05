// Bound to one workspace; no method takes a tenant id.
import type { DigestRunDto } from '@identityhub/contract';
import type { Db } from '../../infrastructure/db/database';
import type { DigestSettingsRecord } from '../../domain/digest-settings-record';

const text = (value: unknown) => (value === null || value === undefined ? null : String(value));

function toRecord(row: Record<string, unknown>): DigestSettingsRecord {
  return {
    tenantId: String(row.tenant_id),
    enabled: Number(row.enabled) === 1,
    projectKey: text(row.project_key),
    lastRun: row.last_run_at
      ? {
          at: String(row.last_run_at),
          outcome: String(row.last_outcome) as DigestRunDto['outcome'],
          postTitle: text(row.last_post_title),
          postUrl: text(row.last_post_url),
          issueKey: text(row.last_issue_key),
          issueUrl: text(row.last_issue_url),
          error: text(row.last_error),
        }
      : null,
  };
}

export class DigestSettingsRepository {
  constructor(
    private readonly db: Db,
    private readonly tenantId: string,
  ) {}

  get(): DigestSettingsRecord | undefined {
    const row = this.db.prepare('SELECT * FROM digest_settings WHERE tenant_id = ?').get(this.tenantId);
    return row ? toRecord(row) : undefined;
  }

  save(settings: { enabled: boolean; projectKey: string | null; updatedBy: string; now: string }): void {
    this.db
      .prepare(
        `INSERT INTO digest_settings (tenant_id, enabled, project_key, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (tenant_id) DO UPDATE SET
           enabled = excluded.enabled, project_key = excluded.project_key,
           updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      )
      .run(this.tenantId, settings.enabled ? 1 : 0, settings.projectKey, settings.updatedBy, settings.now);
  }

  recordRun(run: DigestRunDto): void {
    this.db
      .prepare(
        `UPDATE digest_settings SET
           last_run_at = ?, last_outcome = ?, last_post_title = ?, last_post_url = ?,
           last_issue_key = ?, last_issue_url = ?, last_error = ?
         WHERE tenant_id = ?`,
      )
      .run(run.at, run.outcome, run.postTitle, run.postUrl, run.issueKey, run.issueUrl, run.error, this.tenantId);
  }
}
