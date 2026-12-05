import type Anthropic from '@anthropic-ai/sdk';
import { toAnthropicError } from './anthropic-error';

export interface Prompt {
  system: string;
  user: string;
}

/** `refused`: the model declined. `cut_short`: it stopped before finishing, so the text is partial. */
export interface Completion {
  text: string;
  model: string;
  outcome: 'finished' | 'refused' | 'cut_short';
  stopReason: string | null;
}

export function createCompletion(model: string, client: Anthropic) {
  return async function complete(prompt: Prompt): Promise<Completion> {
    let response;
    try {
      response = await client.beta.messages.create({
        model,
        max_tokens: 16_000,
        output_config: { effort: 'low' },
        // If the model declines, the API retries on its fallback model.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
      });
    } catch (error) {
      throw toAnthropicError(error);
    }

    const stopReason = response.stop_reason ?? null;
    return {
      text: response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('').trim(),
      model: response.model,
      outcome: stopReason === 'end_turn' ? 'finished' : stopReason === 'refusal' ? 'refused' : 'cut_short',
      stopReason,
    };
  };
}
