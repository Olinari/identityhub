import type { MockAgent } from 'undici';

/** Any other key is rejected, as Anthropic would. */
export const ANTHROPIC_KEY = 'sk-ant-api03-test-key-wxyz';

const json = { headers: { 'content-type': 'application/json' } };
const error = (statusCode: number, type: string, message: string) => ({
  statusCode,
  data: { type: 'error', error: { type, message } },
});

/** Anthropic at the network boundary, so the real SDK, summarizer and error mapping all run. */
export class FakeAnthropic {
  /** Remove one to simulate it being revoked. */
  readonly validKeys = new Set([ANTHROPIC_KEY]);
  down = false;
  /** Checking the key still succeeds, as it does for real. */
  outOfCredit = false;
  readonly summariesBy: string[] = [];

  constructor(agent: MockAgent) {
    const pool = agent.get('https://api.anthropic.com');
    pool.intercept({ method: () => true, path: () => this.down }).replyWithError(new Error('connection refused')).persist();
    pool
      .intercept({ method: () => true, path: () => true })
      .reply((options) => ({ ...this.handle(options), responseOptions: json }))
      .persist();
  }

  get summaries(): number {
    return this.summariesBy.length;
  }

  private handle(request: { method: string; path: string; headers?: unknown; body?: unknown }): {
    statusCode: number;
    data: object;
  } {
    const headers = request.headers as Record<string, string | undefined>;
    const key = headers['x-api-key'] ?? headers.authorization?.replace(/^Bearer /, '');
    if (!key || !this.validKeys.has(key)) return error(401, 'authentication_error', 'invalid x-api-key');

    if (request.method === 'GET' && request.path.startsWith('/v1/models')) {
      return { statusCode: 200, data: { data: [], has_more: false, first_id: null, last_id: null } };
    }
    if (request.method === 'POST' && request.path.startsWith('/v1/messages')) {
      if (this.outOfCredit) {
        return error(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.');
      }
      const body = JSON.parse(String(request.body));
      const title = /^Title: (.*)$/m.exec(body.messages[0].content)?.[1];
      this.summariesBy.push(key);
      return {
        statusCode: 200,
        data: {
          id: 'msg_test',
          type: 'message',
          role: 'assistant',
          model: body.model,
          stop_reason: 'end_turn',
          content: [{ type: 'text', text: `A summary of "${title}".` }],
          usage: { input_tokens: 1, output_tokens: 1 },
        },
      };
    }
    return error(404, 'not_found_error', 'Not found');
  }
}
