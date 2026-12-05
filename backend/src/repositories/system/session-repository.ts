// Runs before a workspace is known, or across workspaces.
import type { Db } from '../../infrastructure/db/database';
import type { SessionRecord } from '../../domain/session-record';

export class SessionRepository {
  constructor(private readonly db: Db) {}

  create(input: { idHash: string; userId: string; tenantId: string; now: string; expiresAt: string }): void {
    this.db
      .prepare(
        'INSERT INTO sessions (id_hash, user_id, tenant_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(input.idHash, input.userId, input.tenantId, input.now, input.expiresAt, input.now);
  }

  /** Not tenant-filtered: the session is what identifies the tenant. */
  findByHash(idHash: string): SessionRecord | undefined {
    const row = this.db
      .prepare(
        `SELECT s.id_hash, s.user_id, s.tenant_id, s.expires_at, s.last_seen_at,
                u.email AS user_email, t.name AS tenant_name
           FROM sessions s
           JOIN users u ON u.id = s.user_id
           JOIN tenants t ON t.id = s.tenant_id
          WHERE s.id_hash = ?`,
      )
      .get(idHash);
    if (!row) return undefined;
    return {
      idHash: String(row.id_hash),
      userId: String(row.user_id),
      userEmail: String(row.user_email),
      tenantId: String(row.tenant_id),
      tenantName: String(row.tenant_name),
      expiresAt: String(row.expires_at),
      lastSeenAt: String(row.last_seen_at),
    };
  }

  touch(idHash: string, now: string): void {
    this.db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id_hash = ?').run(now, idHash);
  }

  delete(idHash: string): void {
    this.db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(idHash);
  }

  deleteExpired(now: string): void {
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  }
}
