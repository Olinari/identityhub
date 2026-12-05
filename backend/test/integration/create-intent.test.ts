import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createHarness,
  signUpWithJira,
  type Browser,
  type Harness,
} from '../helpers/harness';

describe('saving the intent before calling Jira', () => {
  let h: Harness;
  let alice: Browser;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithJira(h, 'alice@example.com');
  });
  afterEach(() => h.close());

  const rows = () =>
    h.db.prepare('SELECT state, issue_key, idempotency_key FROM findings ORDER BY created_at').all() as {
      state: string;
      issue_key: string | null;
      idempotency_key: string | null;
    }[];
  const body = { projectKey: 'SEC', title: 'Exposed key in CI logs', description: 'd' };
  const key = { 'idempotency-key': 'attempt-1' };

  describe('Jira refused', () => {
    it('removes the intent, so nothing is listed and the key can be used again', async () => {
      h.jira.fail((request) => request.path === '/rest/api/3/issue', 403);
      expect((await alice.post('/api/findings', body, key)).statusCode).toBe(422);
      expect(rows()).toEqual([]);

      h.jira.clearFailures();
      expect((await alice.post('/api/findings', body, key)).statusCode).toBe(201);
    });
  });

  describe('Jira created the ticket but the answer was lost', () => {
    it.each([
      ['a gateway answered 504', 'lost'],
      ["Jira's 201 arrived unreadable", 'garbled'],
    ] as const)('%s: reports the outcome as unconfirmed, and a retry finds the ticket in Jira instead of creating another', async (_, answer) => {
      h.jira.createAnswer = answer;
      const first = await alice.post('/api/findings', body, key);
      expect(first.statusCode).toBe(502);
      expect(first.json().error.code).toBe('jira_create_unconfirmed');
      expect(first.json().error.message).not.toContain('Nothing was created');
      expect(rows()).toEqual([{ state: 'unknown', issue_key: null, idempotency_key: 'attempt-1' }]);
      h.jira.createAnswer = 'normal';

      const retry = await alice.post('/api/findings', body, key);

      expect(retry.statusCode).toBe(200);
      expect(retry.json()).toMatchObject({ replayed: true, finding: { issueKey: 'SEC-1' } });
      expect(h.jira.issues.size).toBe(1);
      expect(rows()).toEqual([{ state: 'created', issue_key: 'SEC-1', idempotency_key: 'attempt-1' }]);
    });
  });
});
