import { projectKeySchema } from '@identityhub/contract';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { tenantOf, type RouteDeps } from '../helpers';

const searchSchema = z.object({
  query: z.string().trim().max(100).optional(),
});
const projectParamsSchema = z.object({ projectKey: projectKeySchema });

export function registerJiraRoutes(app: FastifyInstance, { services }: RouteDeps): void {
  app.get('/jira/projects', async (request) => {
    const { query } = searchSchema.parse(request.query);
    return { projects: await services.projects.search(tenantOf(request).tenantId, query) };
  });

  app.get('/jira/projects/:projectKey/people', async (request) => {
    const { projectKey } = projectParamsSchema.parse(request.params);
    const { query } = searchSchema.parse(request.query);
    return { people: await services.projects.searchPeople(tenantOf(request).tenantId, projectKey, query) };
  });
}
