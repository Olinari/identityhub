import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DIGEST_TICK_MS } from '../../src/services/digest/digest-service';
import { ANTHROPIC_KEY } from '../helpers/fake-anthropic';
import {
  connectAnthropic,
  createApiKey,
  createHarness,
  reportFinding,
  sampleFinding,
  signUpWithConnectors,
  signUpWithJira,
  type Browser,
  type Harness,
} from '../helpers/harness';

const HOUR = 60 * 60 * 1000;

function documentText(node: any): string {
  if (node.type === 'text') return node.text;
  return (node.content ?? []).map(documentText).join(' ');
}

describe('NHI blog digest', () => {
  let h: Harness;
  let alice: Browser;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithConnectors(h, 'alice@example.com');
  });
  afterEach(() => h.close());

  const turnOn = (browser: Browser, projectKey = 'SEC') =>
    browser.put('/api/digest', { enabled: true, projectKey });
  const checkNow = (browser: Browser) => browser.post('/api/digest/run');

  it('is off until turned on with a project, then files the newest post once, saying an AI wrote it', async () => {
    expect((await alice.get('/api/digest')).json()).toEqual({
      enabled: false,
      projectKey: null,
      intervalHours: null,
      lastRun: null,
    });
    expect((await checkNow(alice)).json().error.code).toBe('digest_off');

    expect((await turnOn(alice)).statusCode).toBe(200);
    const first = await checkNow(alice);

    expect(first.statusCode).toBe(200);
    expect(first.json().lastRun).toMatchObject({
      outcome: 'filed',
      issueKey: 'SEC-1',
      postTitle: h.blog.post.title,
      error: null,
    });
    const issue = h.jira.issues.get('SEC-1')!.fields;
    expect(issue.summary).toBe(h.blog.post.title);
    expect(issue.labels).toEqual(expect.arrayContaining(['identityhub-blog-digest', 'severity-low']));
    const description = documentText(issue.description);
    expect(description).toContain(h.blog.post.url);
    expect(description).toContain('Written by an AI model (test-model) and not reviewed by a person');
    expect(description).toContain(`A summary of "${h.blog.post.title}".`);

    const again = await checkNow(alice);
    expect(again.json().lastRun).toMatchObject({ outcome: 'already_filed', issueKey: 'SEC-1' });
    expect(h.jira.issues.size).toBe(1);
    expect(h.anthropic.summaries).toBe(1);
  });

  it("writes a post's summary once, with the first workspace's key, and a double click checks once", async () => {
    const bob = await signUpWithConnectors(h, 'bob@globex.example');
    await turnOn(alice);
    await turnOn(bob);

    const clicks = await Promise.all([checkNow(alice), checkNow(alice)]);
    const later = await checkNow(bob);

    expect([...clicks, later].map((response) => response.statusCode)).toEqual([200, 200, 200]);
    expect(h.anthropic.summariesBy).toEqual([ANTHROPIC_KEY]);
    expect(h.jira.issues.size).toBe(2);
    const aliceTickets = (await alice.get('/api/findings?projectKey=SEC')).json().findings;
    const bobTickets = (await bob.get('/api/findings?projectKey=SEC')).json().findings;
    expect(aliceTickets).toHaveLength(1);
    expect(bobTickets).toHaveLength(1);
    expect(aliceTickets[0].issueKey).not.toBe(bobTickets[0].issueKey);
  });

  it('files every post published since the last one it filed, oldest first, but not the back catalogue', async () => {
    h.blog.posts.push({ ...h.blog.post, url: 'https://blog.example/blog/older', publishedAt: '2026-01-01T00:00:00.000Z' });
    await turnOn(alice);

    // Just turned on: only the newest post, not the blog's history.
    expect((await checkNow(alice)).json().lastRun).toMatchObject({ outcome: 'filed', issueKey: 'SEC-1' });
    expect(h.jira.issues.size).toBe(1);

    h.blog.publish('second', '2026-06-02T08:00:00.000Z');
    const third = h.blog.publish('third', '2026-06-03T08:00:00.000Z');
    h.clock.advance(11 * 60 * 1000); // past the cached copy of the blog

    const response = await checkNow(alice);

    expect(response.json().lastRun).toMatchObject({ outcome: 'filed', postTitle: third.title, issueKey: 'SEC-3' });
    expect(h.jira.issues.get('SEC-2')!.fields.summary).toBe('Post second');
    expect(h.jira.issues.get('SEC-3')!.fields.summary).toBe('Post third');
    expect(h.jira.issues.size).toBe(3);
  });

  it("doesn't let an API caller take a post's idempotency key", async () => {
    const { secret } = await createApiKey(alice);
    const response = await reportFinding(h, secret, sampleFinding, {
      'idempotency-key': `digest:${h.blog.post.url}`,
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error.details[0].field).toBe('Idempotency-Key');
    expect(h.jira.writes).toHaveLength(0);
  });

  it("answers Check now quickly when Jira asks it to wait, instead of holding the request", async () => {
    await turnOn(alice);
    h.jira.fail((request) => request.method === 'POST' && request.path === '/rest/api/3/issue', 429, {
      headers: { 'retry-after': '20' },
      times: 1,
    });
    const before = h.clock.now().getTime();

    const response = await checkNow(alice);

    expect(response.json().lastRun).toMatchObject({ outcome: 'failed', error: expect.stringContaining('rate limiting') });
    expect(h.clock.now().getTime()).toBe(before);
    expect(h.jira.issues.size).toBe(0);
  });

  it('says why when it can not run, and files nothing', async () => {
    await turnOn(alice);
    h.blog.down = true;

    const response = await checkNow(alice);

    expect(response.statusCode).toBe(200);
    expect(response.json().lastRun).toMatchObject({
      outcome: 'failed',
      issueKey: null,
      error: 'Could not reach https://blog.example/blog.',
    });
    expect(h.jira.writes).toHaveLength(0);
  });

  it("can't be turned on until the workspace connects Anthropic", async () => {
    const carol = await signUpWithJira(h, 'carol@example.com');

    const refused = await turnOn(carol);

    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toMatchObject({ code: 'anthropic_not_connected', message: expect.stringContaining('Connectors page') });
    await connectAnthropic(carol);
    expect((await turnOn(carol)).statusCode).toBe(200);
  });

  it('a revoked Anthropic key marks the connection invalid, and reconnecting fixes it', async () => {
    await turnOn(alice);
    h.anthropic.validKeys.delete(ANTHROPIC_KEY);

    const failed = await checkNow(alice);

    expect(failed.json().lastRun).toMatchObject({ outcome: 'failed', error: expect.stringContaining('Reconnect Anthropic') });
    expect((await alice.get('/api/connectors')).json().anthropic).toMatchObject({ status: 'invalid' });
    expect(h.jira.writes).toHaveLength(0);

    const newKey = 'sk-ant-api03-replacement';
    h.anthropic.validKeys.add(newKey);
    await connectAnthropic(alice, newKey);
    expect((await alice.get('/api/connectors')).json().anthropic).toMatchObject({ status: 'active', keyHint: 'ment' });
    expect((await checkNow(alice)).json().lastRun).toMatchObject({ outcome: 'filed' });
    expect(h.anthropic.summariesBy).toEqual([newKey]);
  });

  it('says when the key has no credit left, without asking to reconnect it', async () => {
    await turnOn(alice);
    h.anthropic.outOfCredit = true;

    const failed = await checkNow(alice);

    expect(failed.json().lastRun).toMatchObject({ outcome: 'failed', error: expect.stringContaining('no credit left') });
    expect((await alice.get('/api/connectors')).json().anthropic).toMatchObject({ status: 'active' });
    expect(h.jira.writes).toHaveLength(0);
  });

  it("never hands one workspace another's failed summary when they check at the same moment", async () => {
    const bob = await signUpWithConnectors(h, 'bob@globex.example');
    const bobKey = 'sk-ant-api03-bobs-own-key';
    h.anthropic.validKeys.add(bobKey);
    await connectAnthropic(bob, bobKey);
    await turnOn(alice);
    await turnOn(bob);
    h.anthropic.validKeys.delete(ANTHROPIC_KEY); // Alice's key is revoked; Bob's still works.

    const [aliceRun, bobRun] = await Promise.all([checkNow(alice), checkNow(bob)]);

    expect(aliceRun.json().lastRun).toMatchObject({ outcome: 'failed' });
    expect(bobRun.json().lastRun).toMatchObject({ outcome: 'filed' });
    expect(h.anthropic.summariesBy).toEqual([bobKey]);
  });

  it("doesn't file for a workspace that disconnected Anthropic, even when the summary is already written", async () => {
    const bob = await signUpWithConnectors(h, 'bob@globex.example');
    await turnOn(alice);
    await turnOn(bob);
    await checkNow(alice);
    await bob.delete('/api/connectors/anthropic');

    const response = await checkNow(bob);

    expect(response.json().lastRun).toMatchObject({ outcome: 'failed', error: expect.stringContaining('not connected') });
    expect(h.jira.issues.size).toBe(1);
  });
});

describe('NHI blog digest on a schedule', () => {
  let h: Harness;

  beforeEach(async () => {
    // Only the scheduler's own timer is faked; the app's clock is the harness's.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    h = await createHarness({
      digest: { blogUrl: 'https://blog.example/blog', model: 'test-model', intervalMs: 6 * HOUR, runsPerMinute: 5 },
    });
  });
  afterEach(async () => {
    await h.close();
    vi.useRealTimers();
  });

  const lastRun = async (browser: Browser) => (await browser.get('/api/digest')).json().lastRun;
  /** One scheduler tick, then wait until `done` holds. */
  async function tick(done: () => Promise<void>) {
    await vi.advanceTimersByTimeAsync(DIGEST_TICK_MS);
    await vi.waitFor(done);
  }

  it('checks every workspace that is due, and one broken workspace does not stop the others', async () => {
    const alice = await signUpWithConnectors(h, 'alice@example.com');
    const bob = await signUpWithConnectors(h, 'bob@globex.example');
    await alice.put('/api/digest', { enabled: true, projectKey: 'SEC' });
    await bob.put('/api/digest', { enabled: true, projectKey: 'SEC' });
    // Alice's stored Jira token can no longer be read (say, ENCRYPTION_KEY was rotated): an unexpected error.
    h.db
      .prepare(
        `UPDATE connections SET secret_enc = 'unreadable'
         WHERE provider = 'jira' AND tenant_id = (SELECT tenant_id FROM users WHERE email = 'alice@example.com')`,
      )
      .run();

    await tick(async () => expect(await lastRun(bob)).toMatchObject({ outcome: 'filed' }));
    expect(await lastRun(alice)).toMatchObject({ outcome: 'failed', error: expect.stringContaining('on our side') });
    expect(h.jira.issues.size).toBe(1);

    // Not due again until the interval has passed, however often the timer ticks.
    const filedAt = (await lastRun(bob)).at;
    await vi.advanceTimersByTimeAsync(DIGEST_TICK_MS * 3);
    expect((await lastRun(bob)).at).toBe(filedAt);

    h.clock.advance(6 * HOUR);
    await tick(async () => expect(await lastRun(bob)).toMatchObject({ outcome: 'already_filed' }));
    expect(h.jira.issues.size).toBe(1);
    expect(h.anthropic.summaries).toBe(1);
  });

  it('a scheduled check waits as long as Jira asks, then files', async () => {
    const alice = await signUpWithConnectors(h, 'alice@example.com');
    await alice.put('/api/digest', { enabled: true, projectKey: 'SEC' });
    h.jira.fail((request) => request.method === 'POST' && request.path === '/rest/api/3/issue', 429, {
      headers: { 'retry-after': '20' },
      times: 1,
    });
    const before = h.clock.now().getTime();

    await tick(async () => expect(await lastRun(alice)).toMatchObject({ outcome: 'filed', issueKey: 'SEC-1' }));

    expect(h.clock.now().getTime() - before).toBeGreaterThanOrEqual(20_000);
    expect(h.jira.issues.size).toBe(1);
  });
});
