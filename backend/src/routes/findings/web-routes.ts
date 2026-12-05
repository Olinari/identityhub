import { FINDING_SORT_FIELDS, SORT_ORDERS, projectKeySchema } from '@identityhub/contract';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tenantOf, type RouteDeps } from '../helpers';
import { createFinding } from './handlers/create-finding';

const listFindingsQuerySchema = z.object({
  projectKey: projectKeySchema,
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  sort: z.enum(FINDING_SORT_FIELDS).default('created'),
  order: z.enum(SORT_ORDERS).default('desc'),
  refresh: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export function registerWebFindingRoutes(app: FastifyInstance, { services }: RouteDeps): void {
  app.get('/findings', async (request) =>
    services.findings.list(tenantOf(request), listFindingsQuerySchema.parse(request.query)),
  );

  app.post('/findings', async (request, reply) => {
    const { status, body } = await createFinding(services.findings, 'ui', request);
    return reply.status(status).send(body);
  });
}
