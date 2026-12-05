import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tenantOf, type RouteDeps } from '../helpers';

const projectSearchSchema = z.object({
  query: z.string().trim().max(100).optional(),
});

export function registerJiraRoutes(app: FastifyInstance, { services }: RouteDeps): void {
  app.get('/jira/projects', async (request) => {
    const { query } = projectSearchSchema.parse(request.query);
    return { projects: await services.projects.search(tenantOf(request).tenantId, query) };
  });
}
