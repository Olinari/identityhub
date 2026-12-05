import { createFindingSchema, type CreateFindingResponse } from '@identityhub/contract';
import type { FastifyRequest } from 'fastify';
import type { FindingService } from '../../../services/findings/finding-service';
import { readIdempotencyKey, tenantOf } from '../../helpers';

/** 201 only when a ticket was actually created; a repeat or a replay is a 200. */
export async function createFinding(
  findings: FindingService,
  source: 'ui' | 'api',
  request: FastifyRequest,
): Promise<{ status: 200 | 201; body: CreateFindingResponse }> {
  const input = createFindingSchema.parse(request.body);
  const { created, ...body } = await findings.create(tenantOf(request), input, {
    source,
    idempotencyKey: readIdempotencyKey(request),
  });
  return { status: created ? 201 : 200, body };
}
