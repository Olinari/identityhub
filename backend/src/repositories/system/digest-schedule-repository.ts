// Runs before a workspace is known, or across workspaces.
import type { Db } from '../../infrastructure/db/database';

export class DigestScheduleRepository {
  constructor(private readonly db: Db) {}

  listDue(cutoffs: { lastRunBefore: string; failedRunBefore: string }): string[] {
    return this.db
      .prepare(
        `SELECT tenant_id FROM digest_settings
         WHERE enabled = 1 AND project_key IS NOT NULL
           AND (last_run_at IS NULL OR last_run_at <= ? OR (last_outcome = 'failed' AND last_run_at <= ?))
         ORDER BY last_run_at, updated_at`,
      )
      .all(cutoffs.lastRunBefore, cutoffs.failedRunBefore)
      .map((row) => String(row.tenant_id));
  }
}
