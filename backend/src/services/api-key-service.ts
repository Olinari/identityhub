import { randomBytes, randomUUID } from 'node:crypto';
import type { ApiKeyDto, ApiKeyScope, CreateApiKeyInput, CreateApiKeyResponse } from '@identityhub/contract';
import type { TenantContext } from '../security/tenant-context';
import type { Clock } from '../infrastructure/clock';
import { randomToken, sha256Hex } from '../security/crypto';
import { AppError, errors } from '../errors/app-error';
import type { ApiKeyLookupRepository } from '../repositories/system/api-key-lookup-repository';
import type { ApiKeyRecord } from '../domain/api-key-record';
import type { ApiKeyRepository } from '../repositories/tenant/api-key-repository';
import type { ForTenant } from '../repositories/tenant/for-tenant';

const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_FORMAT = /^ihk_[a-f0-9]{8}_[A-Za-z0-9_-]{43}$/;

export class ApiKeyService {
  constructor(
    private readonly keys: ForTenant<ApiKeyRepository>,
    private readonly lookup: ApiKeyLookupRepository,
    private readonly clock: Clock,
  ) {}

  create(tenantId: string, userId: string, input: CreateApiKeyInput): CreateApiKeyResponse {
    const now = this.clock.now();
    // ihk_<prefix>_<256-bit secret>. Random enough that a plain SHA-256 is safe storage, unlike a password.
    const prefix = `ihk_${randomBytes(4).toString('hex')}`;
    const secret = `${prefix}_${randomToken(32)}`;

    const record = this.keys(tenantId).create({
      id: randomUUID(),
      name: input.name,
      prefix,
      keyHash: sha256Hex(secret),
      scopes: [...new Set(input.scopes)],
      allowedProjects: input.allowedProjects === '*' ? null : [...new Set(input.allowedProjects)],
      createdBy: userId,
      createdAt: now.toISOString(),
      expiresAt:
        input.expiresInDays === null ? null : new Date(now.getTime() + input.expiresInDays * DAY_MS).toISOString(),
    });
    return { apiKey: toPublicApiKey(record), secret };
  }

  list(tenantId: string): ApiKeyDto[] {
    return this.keys(tenantId).list().map(toPublicApiKey);
  }

  revoke(tenantId: string, id: string): void {
    if (!this.keys(tenantId).revoke(id, this.clock.now().toISOString())) {
      throw errors.notFound('API key');
    }
  }

  /** For the rate limiter, before authentication: every spelling of a key shares one limit. */
  keyIdFor(authorization: string | undefined): string | null {
    const presented = presentedKey(authorization);
    return presented ? (this.lookup.findByHash(sha256Hex(presented))?.id ?? null) : null;
  }

  /** Every failure gives the same answer, so a caller can't tell an unknown key from a revoked one. */
  authenticate(authorization: string | undefined, requiredScope: ApiKeyScope): TenantContext {
    const presented = presentedKey(authorization);
    if (!presented) throw errors.invalidApiKey();

    const record = this.lookup.findByHash(sha256Hex(presented));
    const now = this.clock.now();
    if (!record || record.revokedAt || (record.expiresAt && new Date(record.expiresAt).getTime() <= now.getTime())) {
      throw errors.invalidApiKey();
    }
    if (!record.scopes.includes(requiredScope)) {
      throw new AppError('forbidden', 'insufficient_scope', `This API key does not have the ${requiredScope} scope.`);
    }

    this.keys(record.tenantId).touchLastUsed(record.id, now.toISOString());
    return {
      tenantId: record.tenantId,
      actor: { type: 'apiKey', id: record.id, name: record.name },
      allowedProjects: record.allowedProjects,
    };
  }
}

/** Never the hash; the secret is shown once, at creation. */
function toPublicApiKey(record: ApiKeyRecord): ApiKeyDto {
  return {
    id: record.id,
    name: record.name,
    prefix: record.prefix,
    scopes: record.scopes,
    allowedProjects: record.allowedProjects,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    lastUsedAt: record.lastUsedAt,
    revokedAt: record.revokedAt,
  };
}

function presentedKey(authorization: string | undefined): string | null {
  const presented = /^Bearer\s+(\S+)$/i.exec(authorization ?? '')?.[1];
  return presented && KEY_FORMAT.test(presented) ? presented : null;
}
