import Anthropic from '@anthropic-ai/sdk';

/** The provider's own error text stays in `cause`, for the server log only. */
export type AnthropicErrorReason =
  | 'key_rejected'
  | 'no_credit'
  | 'forbidden'
  | 'rate_limited'
  | 'unreachable'
  | 'provider_error';

export class AnthropicError extends Error {
  constructor(
    readonly reason: AnthropicErrorReason,
    readonly status: number | undefined,
    options?: { cause?: unknown },
  ) {
    super(`Anthropic call failed: ${reason}${status ? ` (HTTP ${status})` : ''}`, options);
    this.name = 'AnthropicError';
  }
}

/** Anything that isn't an Anthropic SDK error is returned unchanged. */
export function toAnthropicError(error: unknown): unknown {
  const cause = { cause: error };
  // Most specific first: the connection and timeout errors extend APIError too.
  if (error instanceof Anthropic.AuthenticationError) return new AnthropicError('key_rejected', 401, cause);
  if (isOutOfCredit(error)) return new AnthropicError('no_credit', error.status, cause);
  if (error instanceof Anthropic.PermissionDeniedError) return new AnthropicError('forbidden', 403, cause);
  if (error instanceof Anthropic.RateLimitError) return new AnthropicError('rate_limited', 429, cause);
  if (error instanceof Anthropic.APIConnectionError) return new AnthropicError('unreachable', undefined, cause);
  if (error instanceof Anthropic.APIError) return new AnthropicError('provider_error', error.status, cause);
  return error;
}

/**
 * A 402, or a plain 400 whose only sign is its message (there is no error code for no credit left).
 * If the wording changes this stops matching, and the error is a generic provider error again.
 */
function isOutOfCredit(error: unknown): error is InstanceType<typeof Anthropic.APIError> {
  if (error instanceof Anthropic.PaymentRequiredError) return true;
  return error instanceof Anthropic.BadRequestError && /credit balance/i.test(error.apiMessage ?? '');
}
