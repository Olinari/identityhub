// Bound to one workspace; no method takes a tenant id.
import type { ApiKeyScope } from '@identityhub/contract';
import type { Db } from '../../infrastructure/db/database';
import type { ApiKeyRecord } from '../../domain/api-key-record';

export const API_KEY_COLUMNS =
  'id, tenant_id, name, prefix, scopes, allowed_projects, created_at, expires_at, last_used_at, revoked_at';

export function toApiKeyRecord(row: Record<string, unknown>): ApiKeyRecord {
  const text = (value: unknown) => (value === null || value === undefined ? null : String(value));
  return {
    id: String(row.id),
    tenantId: String(row.tenant_id),
    name: String(row.name),
    prefix: String(row.prefix),
    scopes: JSON.parse(String(row.scopes)) as ApiKeyScope[],
    allowedProjects: row.allowed_projects === null ? null : (JSON.parse(String(row.allowed_projects)) as string[]),
    createdAt: String(row.created_at),
    expiresAt: text(row.expires_at),
    lastUsedAt: text(row.last_used_at),
    revokedAt: text(row.revoked_at),
  };
}

export class ApiKeyRepository {
  constructor(
    private readonly db: Db,
    private readonly tenantId: string,
  ) {}

  create(input: {
    id: string;
    name: string;
    prefix: string;
    keyHash: string;
    scopes: ApiKeyScope[];
    allowedProjects: string[] | null;
    createdBy: string;
    createdAt: string;
    expiresAt: string | null;
  }): ApiKeyRecord {
    this.db
      .prepare(
        `INSERT INTO api_keys
           (id, tenant_id, name, prefix, key_hash, scopes, allowed_projects, created_by, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        this.tenantId,
        input.name,
        input.prefix,
        input.keyHash,
        JSON.stringify(input.scopes),
        input.allowedProjects === null ? null : JSON.stringify(input.allowedProjects),
        input.createdBy,
        input.createdAt,
        input.expiresAt,
      );
    return {
      id: input.id,
      tenantId: this.tenantId,
      name: input.name,
      prefix: input.prefix,
      scopes: input.scopes,
      allowedProjects: input.allowedProjects,
      createdAt: input.createdAt,
      expiresAt: input.expiresAt,
      lastUsedAt: null,
      revokedAt: null,
    };
  }

  list(): ApiKeyRecord[] {
    return this.db
      .prepare(`SELECT ${API_KEY_COLUMNS} FROM api_keys WHERE tenant_id = ? ORDER BY created_at DESC`)
      .all(this.tenantId)
      .map(toApiKeyRecord);
  }

  /** Returns false when the key does not exist in this tenant. */
  revoke(id: string, now: string): boolean {
    const result = this.db
      .prepare('UPDATE api_keys SET revoked_at = COALESCE(revoked_at, ?) WHERE tenant_id = ? AND id = ?')
      .run(now, this.tenantId, id);
    return Number(result.changes) > 0;
  }

  touchLastUsed(id: string, now: string): void {
    this.db.prepare('UPDATE api_keys SET last_used_at = ? WHERE tenant_id = ? AND id = ?').run(now, this.tenantId, id);
  }
}
