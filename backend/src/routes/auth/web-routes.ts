import { loginSchema, registerSchema } from '@identityhub/contract';
import type { FastifyInstance } from 'fastify';
import { errors } from '../../errors/app-error';
import { toPublicSession } from '../../services/auth-service';
import { rateLimitConfig, type RouteDeps } from '../helpers';
import { clearSessionCookie, readSessionCookie, setSessionCookie } from './session-cookie';

export function registerAuthRoutes(app: FastifyInstance, { services, config }: RouteDeps): void {
  const limited = rateLimitConfig(config.rateLimit.loginPerMinute);

  app.post('/auth/register', limited, async (request, reply) => {
    const input = registerSchema.parse(request.body);
    const { token, session } = await services.auth.register(input);
    setSessionCookie(reply, token, config);
    return reply.status(201).send(session);
  });

  app.post('/auth/login', limited, async (request, reply) => {
    const input = loginSchema.parse(request.body);
    const { token, session } = await services.auth.login(input);
    setSessionCookie(reply, token, config);
    return reply.send(session);
  });

  // Works with or without a valid session, so logging out twice is not an error.
  app.post('/auth/logout', async (request, reply) => {
    services.auth.logout(readSessionCookie(request));
    clearSessionCookie(reply, config);
    return reply.status(204).send();
  });

  app.get('/auth/me', async (request) => {
    const session = services.auth.resolve(readSessionCookie(request));
    if (!session) throw errors.unauthenticated();
    return toPublicSession(session);
  });
}
