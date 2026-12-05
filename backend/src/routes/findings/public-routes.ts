import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { rateLimitConfig, tenantOf, type RouteDeps } from '../helpers';
import { createFinding } from './handlers/create-finding';

const findingParamsSchema = z.object({ id: z.string().uuid('Not a finding id') });

export function registerPublicFindingRoutes(app: FastifyInstance, { services, config }: RouteDeps): void {
  const limited = rateLimitConfig(config.rateLimit.apiKeyPerMinute, (request) => {
    const keyId = services.apiKeys.keyIdFor(request.headers.authorization);
    return keyId ? `key:${keyId}` : `ip:${request.ip}`;
  });

  app.post('/findings', { config: { ...limited.config, requiredScope: 'findings:create' } }, async (request, reply) => {
    const { status, body } = await createFinding(services.findings, 'api', request);
    return reply.header('location', `/api/v1/findings/${body.finding.id}`).status(status).send(body);
  });

  app.get('/findings/:id', { config: { ...limited.config, requiredScope: 'findings:read' } }, async (request) => {
    const { id } = findingParamsSchema.parse(request.params);
    return services.findings.get(tenantOf(request), id);
  });
}
