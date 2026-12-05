import type { ApiKeyScope } from '@identityhub/contract';
import type { FastifyRequest } from 'fastify';
import type { TenantContext } from '../security/tenant-context';
import type { Config } from '../config';
import type { Services } from '../services/build-services';
import { AppError, errors } from '../errors/app-error';
import { DIGEST_IDEMPOTENCY_PREFIX } from '../services/digest/post-to-finding';

export interface RouteDeps {
  services: Services;
  config: Config;
}

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Checked by the API-key hook. */
    requiredScope?: ApiKeyScope;
  }
  interface FastifyRequest {
    tenant: TenantContext | null;
  }
}

export function tenantOf(request: FastifyRequest): TenantContext {
  if (!request.tenant) throw errors.unauthenticated();
  return request.tenant;
}

export function userOf(request: FastifyRequest): { tenantId: string; userId: string } {
  const tenant = tenantOf(request);
  if (tenant.actor.type !== 'user') throw errors.unauthenticated();
  return { tenantId: tenant.tenantId, userId: tenant.actor.id };
}

export function readIdempotencyKey(request: FastifyRequest): string | undefined {
  const header = request.headers['idempotency-key'];
  if (header === undefined) return undefined;
  const value = (Array.isArray(header) ? header[0] : header)?.trim() ?? '';
  if (value.length < 1 || value.length > 255) {
    throw new AppError('invalid', 'validation_failed', 'Some fields are missing or invalid.', [
      { field: 'Idempotency-Key', message: 'Idempotency-Key must be between 1 and 255 characters.' },
    ]);
  }
  // Otherwise a caller could claim a blog post's key first, and the digest would think it was filed.
  if (value.startsWith(DIGEST_IDEMPOTENCY_PREFIX)) {
    throw new AppError('invalid', 'validation_failed', 'Some fields are missing or invalid.', [
      {
        field: 'Idempotency-Key',
        message: `Idempotency-Key can't start with "${DIGEST_IDEMPOTENCY_PREFIX}". That prefix is used by the blog digest.`,
      },
    ]);
  }
  return value;
}

export function rateLimitConfig(
  max: number,
  keyGenerator?: (request: FastifyRequest) => string,
): { config: { rateLimit: Record<string, unknown>; requiredScope?: ApiKeyScope } } {
  return { config: { rateLimit: { max, timeWindow: '1 minute', ...(keyGenerator ? { keyGenerator } : {}) } } };
}
