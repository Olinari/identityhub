// Bound to one workspace; no method takes a tenant id.
import type { ConnectorProvider } from '@identityhub/contract';
import type { Db } from '../../infrastructure/db/database';
import type { ConnectionRecord } from '../../domain/connection-record';

export class ConnectionRepository {
  constructor(
    private readonly db: Db,
    private readonly tenantId: string,
  ) {}

  get(provider: ConnectorProvider): ConnectionRecord | undefined {
    const row = this.db
      .prepare(
        `SELECT tenant_id, provider, settings, secret_enc, status, verified_at
           FROM connections WHERE tenant_id = ? AND provider = ?`,
      )
      .get(this.tenantId, provider);
    if (!row) return undefined;
    return {
      tenantId: String(row.tenant_id),
      provider,
      settings: JSON.parse(String(row.settings)),
      secretEnc: String(row.secret_enc),
      status: row.status === 'invalid' ? 'invalid' : 'active',
      verifiedAt: String(row.verified_at),
    };
  }

  upsert(input: {
    provider: ConnectorProvider;
    settings: object;
    secretEnc: string;
    verifiedAt: string;
    createdBy: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO connections (tenant_id, provider, settings, secret_enc, status, verified_at, created_by)
         VALUES (?, ?, ?, ?, 'active', ?, ?)
         ON CONFLICT (tenant_id, provider) DO UPDATE SET
           settings = excluded.settings,
           secret_enc = excluded.secret_enc,
           status = 'active',
           verified_at = excluded.verified_at,
           created_by = excluded.created_by`,
      )
      .run(
        this.tenantId,
        input.provider,
        JSON.stringify(input.settings),
        input.secretEnc,
        input.verifiedAt,
        input.createdBy,
      );
  }

  /** Only if the row still holds that secret: a reconnect during the failing call stays valid. */
  markInvalid(provider: ConnectorProvider, secretEnc: string): void {
    this.db
      .prepare("UPDATE connections SET status = 'invalid' WHERE tenant_id = ? AND provider = ? AND secret_enc = ?")
      .run(this.tenantId, provider, secretEnc);
  }

  delete(provider: ConnectorProvider): void {
    this.db.prepare('DELETE FROM connections WHERE tenant_id = ? AND provider = ?').run(this.tenantId, provider);
  }
}
