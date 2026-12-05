import Anthropic from '@anthropic-ai/sdk';
import { createCompletion, type Completion, type Prompt } from './create-completion';
import { toAnthropicError } from './anthropic-error';

/** The SDK's default is a 10-minute timeout, tried three times. */
const TIMEOUT_MS = 60_000;

/** The edge to Anthropic: nothing else imports the SDK. */
export interface AnthropicApi {
  /** Lists the models: a call that uses no tokens. */
  checkKey(): Promise<void>;
  complete(prompt: Prompt): Promise<Completion>;
}

export type AnthropicApiFactory = (apiKey: string) => AnthropicApi;

export function createAnthropicApi(model: string): AnthropicApiFactory {
  return (apiKey) => {
    // authToken: null, so a token in the server's environment is never sent with the workspace's key.
    const client = new Anthropic({ apiKey, authToken: null, timeout: TIMEOUT_MS, maxRetries: 1 });
    return {
      checkKey: async () => {
        try {
          await client.models.list({ limit: 1 });
        } catch (error) {
          throw toAnthropicError(error);
        }
      },
      complete: createCompletion(model, client),
    };
  };
}
