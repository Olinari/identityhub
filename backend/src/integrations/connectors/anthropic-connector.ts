import { connectAnthropicSchema } from '@identityhub/contract';
import { z } from 'zod';
import type { AnthropicApiFactory } from '../anthropic/anthropic-api';
import { AnthropicError } from '../anthropic/anthropic-error';
import { AppError } from '../../errors/app-error';
import type { Connector } from './connector';

const RECONNECT = 'Reconnect Anthropic on the Connectors page.';

export function createAnthropicConnector(api: AnthropicApiFactory): Connector<'anthropic'> {
  return {
    provider: 'anthropic',
    inputSchema: connectAnthropicSchema,
    settingsSchema: z.object({ keyHint: z.string() }),

    async verify({ apiKey }) {
      try {
        await api(apiKey).checkKey();
      } catch (error) {
        throw connectError(error);
      }
      return { settings: { keyHint: apiKey.slice(-4) }, secret: apiKey };
    },

    client: (_settings, secret) => api(secret),
    rejectsCredential: (error) => error instanceof AnthropicError && error.reason === 'key_rejected',
    toAppError: (error) => toAppError(error),
    notConnected: () =>
      new AppError('conflict', 'anthropic_not_connected', 'Anthropic is not connected yet. Connect it on the Connectors page.'),
    credentialInvalid: () =>
      new AppError('conflict', 'anthropic_credentials_invalid', `Anthropic rejected the saved API key. ${RECONNECT}`),
    describe: (base, { keyHint }) => ({ ...base, keyHint }),
  };
}

function toAppError(error: unknown): unknown {
  if (!(error instanceof AnthropicError)) return error;
  switch (error.reason) {
    case 'key_rejected':
      return new AppError('conflict', 'anthropic_credentials_invalid', `Anthropic rejected the saved API key. ${RECONNECT}`);
    case 'no_credit':
      // The key still works, so the connection isn't marked invalid: adding credit is the fix.
      return new AppError(
        'rejected',
        'anthropic_no_credit',
        "The Anthropic account for this key has no credit left. Add credits in the Anthropic Console, under Plans & Billing.",
      );
    case 'forbidden':
      return new AppError(
        'rejected',
        'anthropic_forbidden',
        "Anthropic refused this request for the key's account. Check the key's access in the Anthropic Console.",
      );
    case 'rate_limited':
      return new AppError('upstream_failed', 'anthropic_rate_limited', 'Anthropic is rate limiting requests. Try again in a minute.');
    case 'unreachable':
      return new AppError('upstream_failed', 'anthropic_unreachable', "Couldn't reach Anthropic. Try again in a moment.");
    default:
      return new AppError(
        'upstream_failed',
        'anthropic_unavailable',
        `Anthropic returned an unexpected error${error.status ? ` (HTTP ${error.status})` : ''}.`,
      );
  }
}

/** Connecting has its own wording: the user is looking at the key field. */
function connectError(error: unknown): unknown {
  if (!(error instanceof AnthropicError)) return error;
  if (error.reason === 'key_rejected' || error.reason === 'forbidden') {
    const message = "Anthropic didn't accept that API key. Check it and try again.";
    return new AppError('rejected', 'anthropic_key_rejected', message, [{ field: 'apiKey', message }]);
  }
  if (error.reason === 'unreachable') {
    return new AppError('upstream_failed', 'anthropic_unreachable', "Couldn't reach Anthropic. Nothing was saved. Try again.");
  }
  return new AppError('upstream_failed', 'anthropic_unavailable', 'Anthropic returned an unexpected error. Nothing was saved.');
}
