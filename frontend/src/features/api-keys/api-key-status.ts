import type { ApiKeyDto } from '@identityhub/contract';

export const STALE_AFTER_DAYS = 90;
const STALE_AFTER_MS = STALE_AFTER_DAYS * 24 * 60 * 60 * 1000;

export type ApiKeyStatus = 'active' | 'stale' | 'expired' | 'revoked';

/** A key that was never used counts as stale from the day it was created. */
export function getApiKeyStatus(apiKey: ApiKeyDto, now: number = Date.now()): ApiKeyStatus {
  if (apiKey.revokedAt) return 'revoked';
  if (apiKey.expiresAt && new Date(apiKey.expiresAt).getTime() <= now) return 'expired';
  const lastActivity = new Date(apiKey.lastUsedAt ?? apiKey.createdAt).getTime();
  if (now - lastActivity > STALE_AFTER_MS) return 'stale';
  return 'active';
}
