import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Config } from './config';
import { AppError, errors } from './errors/app-error';
import type { Clock } from './infrastructure/clock';
import type { Db } from './infrastructure/db/database';
import {
  readSessionCookie,
  registerAuthRoutes,
  registerErrorHandling,
  registerPublicApiRoutes,
  registerSignedInRoutes,
  type RouteDeps,
} from './routes/index';
import { scheduleTask } from './scheduler';
import { scheduledTasks } from './scheduled-tasks';
import { buildServices } from './services/build-services';

/** Jira, the blog and Anthropic are reached over the network, where tests fake them. */
export interface AppDeps {
  config: Config;
  db: Db;
  clock?: Clock;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const { config } = deps;

  const app = Fastify({
    logger: {
      level: config.logLevel,
      redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    },
    bodyLimit: 100 * 1024,
  });

  const services = buildServices(deps, app.log);
  const routeDeps: RouteDeps = { services, config };

  await app.register(cookie);
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) =>
      new AppError(
        'rate_limited',
        'rate_limited',
        `Too many requests. Try again in ${Math.max(1, Math.ceil(context.ttl / 1000))} seconds.`,
      ),
  });

  app.decorateRequest('tenant', null);
  registerErrorHandling(app);

  app.addHook('onSend', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
  });

  await app.register(
    async (web) => {
      // CSRF, on top of SameSite=Lax and JSON-only bodies: state changes must come from our own origin.
      web.addHook('onRequest', async (request) => {
        if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
        const origin = request.headers.origin;
        const fetchSite = request.headers['sec-fetch-site'];
        const crossSite = origin
          ? origin !== config.appOrigin
          : typeof fetchSite === 'string' && !['same-origin', 'none'].includes(fetchSite);
        if (crossSite) throw errors.forbiddenOrigin();
      });

      registerAuthRoutes(web, routeDeps);

      await web.register(async (signedIn) => {
        signedIn.addHook('preHandler', async (request) => {
          const session = services.auth.resolve(readSessionCookie(request));
          if (!session) throw errors.unauthenticated();
          request.tenant = {
            tenantId: session.tenantId,
            actor: { type: 'user', id: session.userId, email: session.userEmail },
            allowedProjects: null,
          };
        });
        registerSignedInRoutes(signedIn, routeDeps);
      });
    },
    { prefix: '/api' },
  );

  for (const task of scheduledTasks(services, config)) scheduleTask(app, task);

  await app.register(
    async (publicApi) => {
      publicApi.addHook('preHandler', async (request) => {
        const scope = request.routeOptions.config.requiredScope;
        if (!scope) throw new Error(`Public route ${request.routeOptions.url} declares no required scope`);
        request.tenant = services.apiKeys.authenticate(request.headers.authorization, scope);
      });
      registerPublicApiRoutes(publicApi, routeDeps);
    },
    { prefix: '/api/v1' },
  );

  return app;
}
