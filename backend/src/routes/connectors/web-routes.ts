import { CONNECTOR_PROVIDERS } from '@identityhub/contract';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tenantOf, userOf, type RouteDeps } from '../helpers';

const providerParams = z.object({ provider: z.enum(CONNECTOR_PROVIDERS) });

/** No response ever includes a credential, in any form. */
export function registerConnectorRoutes(app: FastifyInstance, { services }: RouteDeps): void {
  app.get('/connectors', async (request) => services.connections.list(tenantOf(request).tenantId));

  // The body is checked against the provider's own schema, in the service.
  app.put('/connectors/:provider', async (request) => {
    const { provider } = providerParams.parse(request.params);
    const { tenantId, userId } = userOf(request);
    return services.connections.connect(tenantId, userId, provider, request.body);
  });

  app.delete('/connectors/:provider', async (request, reply) => {
    const { provider } = providerParams.parse(request.params);
    services.connections.disconnect(userOf(request).tenantId, provider);
    return reply.status(204).send();
  });
}
