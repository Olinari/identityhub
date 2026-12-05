import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it } from 'vitest';
import { AnthropicError } from '../../src/integrations/anthropic/anthropic-error';
import { createCompletion } from '../../src/integrations/anthropic/create-completion';
import { summarizePost } from '../../src/services/digest/summarize-post';

const post = {
  url: 'https://blog.example/blog/post',
  title: 'A post',
  publishedAt: null,
  text: 'Article body. '.repeat(40),
};

function clientAnswering(reply: unknown): Anthropic {
  const create = async () => {
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { beta: { messages: { create } } } as unknown as Anthropic;
}

/** The real summarizer on top of the real completion call, with only the SDK client faked. */
function createSummarizer(model: string, client: Anthropic) {
  const complete = createCompletion(model, client);
  return (p: typeof post) => summarizePost({ checkKey: async () => {}, complete }, p);
}

const answer = (fields: object) => ({
  model: 'claude-opus-5-5',
  stop_reason: 'end_turn',
  content: [{ type: 'text', text: 'What the post says.' }],
  ...fields,
});

describe('summarizing a post', () => {
  it('returns the text and the model that actually wrote it', async () => {
    const summarize = createSummarizer('claude-opus-5-5', clientAnswering(answer({ model: 'claude-sonnet-5-5' })));

    expect(await summarize(post)).toEqual({ text: 'What the post says.', model: 'claude-sonnet-5-5' });
  });

  it('uses only a finished answer', async () => {
    for (const stop_reason of ['pause_turn', 'model_context_window_exceeded', 'max_tokens']) {
      const summarize = createSummarizer('m', clientAnswering(answer({ stop_reason })));
      await expect(summarize(post)).rejects.toThrow(/didn't finish/);
    }
    const refused = createSummarizer('m', clientAnswering(answer({ stop_reason: 'refusal' })));
    await expect(refused(post)).rejects.toThrow('The model declined to summarize this post.');
  });

  const badRequest = (message: string) =>
    new Anthropic.BadRequestError(400, { type: 'error', error: { type: 'invalid_request_error', message } }, message, new Headers());

  it("sorts a failed call, keeping the provider's own error text out of the message", async () => {
    const providerError = badRequest('max_tokens: 99999999 is greater than the maximum for this model');
    const summarize = createSummarizer('m', clientAnswering(providerError));

    const error = (await summarize(post).catch((caught: unknown) => caught)) as AnthropicError;

    expect(error).toBeInstanceOf(AnthropicError);
    expect(error).toMatchObject({ reason: 'provider_error', status: 400 });
    expect(error.message).not.toContain('max_tokens');
    expect(error.cause).toBe(providerError); // kept for the server log
  });

  it('recognises an account out of credit: a 400 that says so, or a 402', async () => {
    const lowBalance = badRequest('Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.');
    const paymentRequired = new Anthropic.PaymentRequiredError(402, { type: 'error', error: { type: 'billing_error', message: 'x' } }, 'x', new Headers());

    for (const providerError of [lowBalance, paymentRequired]) {
      const summarize = createSummarizer('m', clientAnswering(providerError));
      await expect(summarize(post)).rejects.toMatchObject({ reason: 'no_credit' });
    }
  });

  it('reports a rejected key as such, so the connection can be marked invalid', async () => {
    const rejected = new Anthropic.AuthenticationError(401, { type: 'error' }, 'invalid x-api-key', new Headers());
    const summarize = createSummarizer('m', clientAnswering(rejected));

    await expect(summarize(post)).rejects.toMatchObject({ reason: 'key_rejected' });
  });
});
