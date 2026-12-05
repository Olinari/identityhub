import type { ApiErrorBody, ApiErrorDetail } from '@identityhub/contract';

/** What went wrong, in the domain's words. Only the HTTP layer turns a kind into a status code. */
export type ErrorKind =
  | 'invalid'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'too_large'
  | 'unsupported_media'
  | 'rejected'
  | 'rate_limited'
  | 'internal'
  | 'upstream_failed'
  | 'upstream_timeout';

/** The only error a client is told about, so every error response has one shape and a human message. */
export class AppError extends Error {
  constructor(
    readonly kind: ErrorKind,
    readonly code: string,
    message: string,
    readonly details?: ApiErrorDetail[],
    readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = 'AppError';
  }

  toBody(): ApiErrorBody {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details ? { details: this.details } : {}),
      },
    };
  }
}

export const errors = {
  unauthenticated: () => new AppError('unauthenticated', 'unauthenticated', 'Sign in to continue.'),
  invalidCredentials: () => new AppError('unauthenticated', 'invalid_credentials', 'Email or password is incorrect.'),
  invalidApiKey: () =>
    new AppError('unauthenticated', 'invalid_api_key', 'The API key is missing, unknown, expired or revoked.', undefined, {
      'www-authenticate': 'Bearer',
    }),
  forbiddenOrigin: () => new AppError('forbidden', 'forbidden_origin', 'This request did not come from the IdentityHub app.'),
  digestOff: () =>
    new AppError('conflict', 'digest_off', 'Turn the blog digest on and choose a project first.'),
  notFound: (what = 'Resource') => new AppError('not_found', 'not_found', `${what} was not found.`),
  validation: (details: ApiErrorDetail[], message = 'Some fields are missing or invalid.') =>
    new AppError('invalid', 'validation_failed', message, details),
  jiraNotConnected: () =>
    new AppError('conflict', 'jira_not_connected', 'Jira is not connected yet. Connect it on the Connectors page.'),
};
