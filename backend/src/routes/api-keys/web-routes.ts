import { createApiKeySchema } from '@identityhub/contract';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tenantOf, userOf, type RouteDeps } from '../helpers';

const paramsSchema = z.object({ id: z.string().uuid() });

export function registerApiKeyRoutes(app: FastifyInstance, { services }: RouteDeps): void {
  app.get('/api-keys', async (request) => ({ apiKeys: services.apiKeys.list(tenantOf(request).tenantId) }));

  // The response is the only time the full key is ever available.
  app.post('/api-keys', async (request, reply) => {
    const { tenantId, userId } = userOf(request);
    const created = services.apiKeys.create(tenantId, userId, createApiKeySchema.parse(request.body));
    return reply.status(201).send(created);
  });

  app.delete('/api-keys/:id', async (request, reply) => {
    const { id } = paramsSchema.parse(request.params);
    services.apiKeys.revoke(userOf(request).tenantId, id);
    return reply.status(204).send();
  });
}
