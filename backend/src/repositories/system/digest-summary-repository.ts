// Runs before a workspace is known, or across workspaces.
import type { Db } from '../../infrastructure/db/database';

/** Summaries of public posts hold nothing of a workspace, so all workspaces share them. */
export class DigestSummaryRepository {
  constructor(private readonly db: Db) {}

  findSummary(postUrl: string, model: string, promptVersion: number): { text: string; model: string } | undefined {
    const row = this.db
      .prepare(
        'SELECT summary, written_by FROM digest_summaries WHERE post_url = ? AND model = ? AND prompt_version = ?',
      )
      .get(postUrl, model, promptVersion);
    return row ? { text: String(row.summary), model: String(row.written_by) } : undefined;
  }

  saveSummary(entry: {
    postUrl: string;
    model: string;
    promptVersion: number;
    summary: string;
    writtenBy: string;
    now: string;
  }): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO digest_summaries (post_url, model, prompt_version, summary, written_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(entry.postUrl, entry.model, entry.promptVersion, entry.summary, entry.writtenBy, entry.now);
  }
}
