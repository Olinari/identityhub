import { updateDigestSettingsSchema } from '@identityhub/contract';
import type { FastifyInstance } from 'fastify';
import { sha256Hex } from '../../security/crypto';
import { readSessionCookie } from '../auth/session-cookie';
import { rateLimitConfig, tenantOf, userOf, type RouteDeps } from '../helpers';

export function registerDigestRoutes(app: FastifyInstance, { services, config }: RouteDeps): void {
  app.get('/digest', async (request) => services.digest.getSettings(tenantOf(request).tenantId));

  app.put('/digest', async (request) =>
    services.digest.updateSettings(userOf(request), updateDigestSettingsSchema.parse(request.body)),
  );

  // No body, so it takes nothing from the browser. Limited per session: every check may cost a model call.
  const limited = rateLimitConfig(config.digest.runsPerMinute, (request) =>
    sha256Hex(readSessionCookie(request) ?? request.ip),
  );
  app.post('/digest/run', limited, async (request) => services.digest.runNow(tenantOf(request)));
}
