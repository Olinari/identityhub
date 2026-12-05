import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  connectJira,
  createApiKey,
  createHarness,
  reportFinding,
  sampleFinding,
  signUp,
  signUpWithJira,
  type Browser,
  type Harness,
} from '../helpers/harness';

describe('tenant isolation', () => {
  let h: Harness;
  let alice: Browser;
  let bob: Browser;
  let aliceKey: { id: string; secret: string };
  let aliceIssueKey: string;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithJira(h, 'alice@acme.example');
    aliceKey = await createApiKey(alice);
    aliceIssueKey = (await alice.post('/api/findings', sampleFinding)).json().finding.issueKey;
    bob = await signUp(h, 'bob@globex.example');
  });
  afterEach(() => h.close());

  it("tenant B cannot see or touch tenant A's tickets, API keys or Jira connection", async () => {
    expect((await bob.get('/api/findings?projectKey=SEC')).json().findings).toEqual([]);
    expect((await bob.get('/api/api-keys')).json().apiKeys).toEqual([]);
    expect((await bob.delete(`/api/api-keys/${aliceKey.id}`)).statusCode).toBe(404);
    expect((await bob.get('/api/connectors')).json().jira).toEqual({ connected: false });

    const jiraCallsBefore = h.jira.requests.length;
    const create = await bob.post('/api/findings', sampleFinding);
    expect(create.json().error.code).toBe('jira_not_connected');
    expect(h.jira.requests.length).toBe(jiraCallsBefore);

    // Tenant A is unaffected: its ticket is listed and its key still works.
    expect((await alice.get('/api/findings?projectKey=SEC')).json().findings).toHaveLength(1);
    expect((await reportFinding(h, aliceKey.secret, { ...sampleFinding, identity: 'another-account' })).statusCode).toBe(201);
  });

  it('an API key acts only as its own tenant, even for a finding the other tenant already has open', async () => {
    await connectJira(bob);
    const bobKey = await createApiKey(bob);

    const response = await reportFinding(h, bobKey.secret, sampleFinding);

    expect(response.statusCode).toBe(201);
    expect(response.json().deduplicated).toBe(false);
    expect(response.json().finding.issueKey).not.toBe(aliceIssueKey);
    expect((await alice.get('/api/findings?projectKey=SEC')).json().findings).toHaveLength(1);
    expect((await bob.get('/api/findings?projectKey=SEC')).json().findings).toHaveLength(1);
  });
});
