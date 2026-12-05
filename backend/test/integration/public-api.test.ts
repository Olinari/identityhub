import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createApiKey,
  createHarness,
  dumpDatabase,
  reportFinding,
  sampleFinding,
  signUpWithJira,
  type Browser,
  type Harness,
} from '../helpers/harness';

const DAY = 24 * 60 * 60 * 1000;

describe('POST /api/v1/findings', () => {
  let h: Harness;
  let alice: Browser;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithJira(h, 'alice@example.com');
  });
  afterEach(() => h.close());

  it('a key is shown once, stored only as a hash, and creates tickets', async () => {
    const key = await createApiKey(alice);
    expect(key.secret).toMatch(/^ihk_[a-f0-9]{8}_[A-Za-z0-9_-]{43}$/);
    expect(dumpDatabase(h.db)).not.toContain(key.secret);
    expect((await alice.get('/api/api-keys')).body).not.toContain(key.secret);

    const response = await reportFinding(h, key.secret, sampleFinding);

    expect(response.statusCode).toBe(201);
    expect(response.json().finding).toMatchObject({ issueKey: 'SEC-1', source: 'api' });

    const [listed] = (await alice.get('/api/api-keys')).json().apiKeys;
    expect(listed.lastUsedAt).toBe(h.clock.now().toISOString());
  });

  describe('authentication', () => {
    const expectRejected = async (apiKey: string | undefined) => {
      const jiraCallsBefore = h.jira.requests.length;
      const response = await reportFinding(h, apiKey, sampleFinding);
      expect(response.statusCode).toBe(401);
      expect(response.json().error.code).toBe('invalid_api_key');
      expect(response.headers['www-authenticate']).toBe('Bearer');
      expect(h.jira.requests.length).toBe(jiraCallsBefore);
    };

    it('refuses a missing, unknown, revoked or expired key, with the same answer and before calling Jira', async () => {
      await expectRejected(undefined);
      await expectRejected(`ihk_0123abcd_${'A'.repeat(43)}`);

      const revoked = await createApiKey(alice);
      expect((await alice.delete(`/api/api-keys/${revoked.id}`)).statusCode).toBe(204);
      await expectRejected(revoked.secret);

      const expiring = await createApiKey(alice, { name: 'expiring', expiresInDays: 30 });
      h.clock.advance(29 * DAY);
      expect((await reportFinding(h, expiring.secret, sampleFinding)).statusCode).toBe(201);
      h.clock.advance(2 * DAY);
      await expectRejected(expiring.secret);
    });
  });

  it('limits each key however its header is spelled, and made-up keys by address', async () => {
    await h.close();
    h = await createHarness({ rateLimit: { loginPerMinute: 10, apiKeyPerMinute: 2 } });
    alice = await signUpWithJira(h, 'alice@example.com');
    const key = await createApiKey(alice);
    const send = (authorization: string) =>
      h.app.inject({ method: 'POST', url: '/api/v1/findings', headers: { authorization }, payload: sampleFinding });

    const spellings = [`Bearer ${key.secret}`, `bearer ${key.secret}`, `BEARER  ${key.secret}`];
    const statuses = [];
    for (const spelling of spellings) statuses.push((await send(spelling)).statusCode);
    expect(statuses.slice(0, 2)).not.toContain(429);
    expect(statuses[2]).toBe(429);

    const madeUp = [];
    for (const letter of 'ABC') madeUp.push((await send(`Bearer ihk_0123abcd_${letter.repeat(43)}`)).statusCode);
    expect(madeUp).toEqual([401, 401, 429]);
  });

  describe('scoped keys', () => {
    it('refuses a project the key was not created for, before Jira is called', async () => {
      const key = await createApiKey(alice, { allowedProjects: ['SEC'] });
      const before = h.jira.requests.length;

      const response = await reportFinding(h, key.secret, { ...sampleFinding, projectKey: 'OPS' });

      expect(response.statusCode).toBe(403);
      expect(response.json().error).toMatchObject({
        code: 'project_not_allowed',
        message: 'This API key is not allowed to create findings in project OPS.',
      });
      expect(h.jira.requests.length).toBe(before);
    });

  });

  describe('idempotency', () => {
    it('the same Idempotency-Key creates one ticket and returns it again', async () => {
      const key = await createApiKey(alice);
      const body = { projectKey: 'SEC', title: 'Blog digest: new post', description: 'summary' };
      const headers = { 'idempotency-key': 'blog:https://example.com/post-1' };

      const first = await reportFinding(h, key.secret, body, headers);
      const second = await reportFinding(h, key.secret, body, headers);

      expect(first.statusCode).toBe(201);
      expect(second.statusCode).toBe(200);
      expect(second.json().replayed).toBe(true);
      expect(second.json().finding).toEqual(first.json().finding);
      expect(h.jira.createdIssues).toHaveLength(1);
    });

    it('a ticket saved before requests were hashed still replays for its project', async () => {
      const key = await createApiKey(alice);
      const headers = { 'idempotency-key': 'before-the-upgrade' };
      await reportFinding(h, key.secret, sampleFinding, headers);
      h.db.prepare('UPDATE findings SET request_hash = NULL').run();

      const retry = await reportFinding(h, key.secret, sampleFinding, headers);

      expect(retry.statusCode).toBe(200);
      expect(retry.json()).toMatchObject({ replayed: true, finding: { issueKey: 'SEC-1' } });
    });

    it("a reused key with a different request is refused, and doesn't reveal the earlier ticket", async () => {
      const secKey = await createApiKey(alice, { allowedProjects: ['SEC'] });
      const opsKey = await createApiKey(alice, { name: 'ops', allowedProjects: ['OPS'] });
      const headers = { 'idempotency-key': 'nightly-scan-1' };
      await reportFinding(h, secKey.secret, sampleFinding, headers);

      const changed = await reportFinding(h, secKey.secret, { ...sampleFinding, severity: 'critical' }, headers);
      const otherProject = await reportFinding(h, opsKey.secret, { ...sampleFinding, projectKey: 'OPS' }, headers);

      for (const response of [changed, otherProject]) {
        expect(response.statusCode).toBe(422);
        expect(response.json().error.code).toBe('idempotency_key_reused');
        expect(response.body).not.toContain('SEC-1');
      }
      expect(h.jira.createdIssues).toHaveLength(1);
    });
  });

  describe('looking a ticket up later', () => {
    const MINUTE = 60 * 1000;
    const lookUp = (apiKey: string, location: string) =>
      h.app.inject({ method: 'GET', url: location, headers: { authorization: `Bearer ${apiKey}` } });

    it('returns the ticket at its Location, with its current status in Jira', async () => {
      const key = await createApiKey(alice, { scopes: ['findings:create', 'findings:read'] });
      const created = await reportFinding(h, key.secret, sampleFinding);
      const location = created.headers.location as string;
      expect(location).toBe(`/api/v1/findings/${created.json().finding.id}`);

      h.jira.issues.get('SEC-1')!.state = 'in_progress';
      h.clock.advance(2 * MINUTE);
      const response = await lookUp(key.secret, location);

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        statusStale: false,
        finding: { issueKey: 'SEC-1', status: { name: 'In Progress', category: 'in_progress' } },
      });
    });

    it("needs the read permission, and another workspace's ticket looks like it does not exist", async () => {
      const createOnly = await createApiKey(alice);
      const location = (await reportFinding(h, createOnly.secret, sampleFinding)).headers.location as string;

      const refused = await lookUp(createOnly.secret, location);
      expect(refused.statusCode).toBe(403);
      expect(refused.json().error.code).toBe('insufficient_scope');

      const bob = await signUpWithJira(h, 'bob@globex.example');
      const bobKey = await createApiKey(bob, { scopes: ['findings:create', 'findings:read'] });
      const elsewhere = await lookUp(bobKey.secret, location);
      expect(elsewhere.statusCode).toBe(404);
      expect(elsewhere.json().error.code).toBe('not_found');
    });
  });
});
