import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../../config';

const NAME = 'ih_session';

/** HttpOnly so injected script can't steal it; SameSite=Lax against CSRF; Secure in production. */
function attributes(config: Config) {
  return { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' } as const;
}

export function readSessionCookie(request: FastifyRequest): string | undefined {
  return request.cookies[NAME];
}

export function setSessionCookie(reply: FastifyReply, token: string, config: Config): void {
  reply.setCookie(NAME, token, { ...attributes(config), maxAge: Math.floor(config.session.absoluteTtlMs / 1000) });
}

/** Must match the attributes it was set with, or the browser keeps it. */
export function clearSessionCookie(reply: FastifyReply, config: Config): void {
  reply.clearCookie(NAME, attributes(config));
}
