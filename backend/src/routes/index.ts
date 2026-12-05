import type { FastifyInstance } from 'fastify';
import { registerApiKeyRoutes } from './api-keys/web-routes';
import { registerConnectorRoutes } from './connectors/web-routes';
import { registerDigestRoutes } from './digest/web-routes';
import { registerPublicFindingRoutes } from './findings/public-routes';
import { registerWebFindingRoutes } from './findings/web-routes';
import type { RouteDeps } from './helpers';
import { registerJiraRoutes } from './jira/web-routes';

export { readSessionCookie } from './auth/session-cookie';
export { registerAuthRoutes } from './auth/web-routes';
export { registerErrorHandling } from './error-handler';
export type { RouteDeps } from './helpers';

/** Under /api, behind the session hook. */
export function registerSignedInRoutes(app: FastifyInstance, deps: RouteDeps): void {
  registerConnectorRoutes(app, deps);
  registerJiraRoutes(app, deps);
  registerWebFindingRoutes(app, deps);
  registerApiKeyRoutes(app, deps);
  registerDigestRoutes(app, deps);
}

/** Under /api/v1, behind the API-key hook. Each route declares its scope. */
export function registerPublicApiRoutes(app: FastifyInstance, deps: RouteDeps): void {
  registerPublicFindingRoutes(app, deps);
}
