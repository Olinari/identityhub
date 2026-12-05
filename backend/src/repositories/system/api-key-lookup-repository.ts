// Runs before a workspace is known, or across workspaces.
import type { Db } from '../../infrastructure/db/database';
import type { ApiKeyRecord } from '../../domain/api-key-record';
import { API_KEY_COLUMNS, toApiKeyRecord } from '../tenant/api-key-repository';

export class ApiKeyLookupRepository {
  constructor(private readonly db: Db) {}

  /** Not tenant-filtered: the key is what identifies the tenant. */
  findByHash(keyHash: string): ApiKeyRecord | undefined {
    const row = this.db.prepare(`SELECT ${API_KEY_COLUMNS} FROM api_keys WHERE key_hash = ?`).get(keyHash);
    return row ? toApiKeyRecord(row) : undefined;
  }
}
