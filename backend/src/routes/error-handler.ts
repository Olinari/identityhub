import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { AppError, errors, type ErrorKind } from '../errors/app-error';

/** Register before any routes: a plugin inherits only the handlers that exist when it is registered. */
export function registerErrorHandling(app: FastifyInstance): void {
  app.setNotFoundHandler((request, reply) => {
    void reply.status(404).send(errors.notFound(`${request.method} ${request.url.split('?')[0]}`).toBody());
  });

  app.setErrorHandler((error, request, reply) => {
    const appError = toAppError(error, request);
    if (appError.headers) reply.headers(appError.headers);
    void reply.status(httpStatusOf(appError, error)).send(appError.toBody());
  });
}

/** The one place a kind of failure becomes an HTTP status. */
const HTTP_STATUS: Record<ErrorKind, number> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  too_large: 413,
  unsupported_media: 415,
  rejected: 422,
  rate_limited: 429,
  internal: 500,
  upstream_failed: 502,
  upstream_timeout: 504,
};

/** Fastify's own 4xx errors (e.g. a wrong method) keep the status Fastify chose. */
function httpStatusOf(appError: AppError, original: unknown): number {
  const frameworkStatus = (original as { statusCode?: unknown }).statusCode;
  if (appError.code === 'bad_request' && typeof frameworkStatus === 'number') return frameworkStatus;
  return HTTP_STATUS[appError.kind];
}

function toAppError(error: unknown, request: FastifyRequest): AppError {
  if (error instanceof AppError) return error;

  if (error instanceof ZodError) {
    return errors.validation(
      error.issues.map((issue) => {
        if (issue.code === 'unrecognized_keys') {
          return { field: issue.keys[0] ?? 'body', message: `Unknown field: ${issue.keys.join(', ')}.` };
        }
        if (issue.path.length === 0) {
          return { field: 'body', message: 'Send a JSON object in the request body.' };
        }
        return { field: issue.path.join('.'), message: issue.message };
      }),
    );
  }

  const status = (error as { statusCode?: unknown }).statusCode;
  const code = (error as { code?: unknown }).code;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    if (status === 413) return new AppError('too_large', 'payload_too_large', 'The request body is too large.');
    if (status === 415) {
      return new AppError('unsupported_media', 'unsupported_media_type', 'Send the request body as application/json.');
    }
    if (code === 'FST_ERR_CTP_INVALID_JSON_BODY' || code === 'FST_ERR_CTP_EMPTY_JSON_BODY') {
      return new AppError('invalid', 'invalid_json', 'The request body is not valid JSON.');
    }
    return new AppError('invalid', 'bad_request', 'The request could not be understood.');
  }

  // Anything else is a bug: log the detail, tell the client nothing.
  request.log.error({ err: error }, 'unhandled error');
  return new AppError('internal', 'internal_error', 'Something went wrong on our side. Try again.');
}
