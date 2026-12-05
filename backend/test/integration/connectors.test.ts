import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ANTHROPIC_KEY } from '../helpers/fake-anthropic';
import { JIRA_EMAIL, JIRA_SITE, JIRA_TOKEN } from '../helpers/fake-jira';
import { connectAnthropic, createHarness, dumpDatabase, signUp, type Browser, type Harness } from '../helpers/harness';

describe('Connectors', () => {
  let h: Harness;
  let alice: Browser;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUp(h, 'alice@example.com');
  });
  afterEach(() => h.close());

  const connectJira = (overrides: Record<string, string> = {}) =>
    alice.put('/api/connectors/jira', { siteUrl: JIRA_SITE, email: JIRA_EMAIL, apiToken: JIRA_TOKEN, ...overrides });
  const connectors = async () => (await alice.get('/api/connectors')).json();

  it('lists every service, none connected at first', async () => {
    expect(await connectors()).toEqual({ jira: { connected: false }, anthropic: { connected: false } });
  });

  it('saves a Jira token only after Jira accepts it, stores it encrypted, and never returns it', async () => {
    const rejected = await connectJira({ apiToken: 'wrong-token' });
    expect(rejected.statusCode).toBe(422);
    expect(rejected.json().error.code).toBe('jira_credentials_rejected');
    expect((await connectors()).jira).toEqual({ connected: false });

    const accepted = await connectJira();
    expect(accepted.statusCode).toBe(200);
    expect(accepted.json()).toMatchObject({ connected: true, status: 'active', siteUrl: JIRA_SITE, displayName: 'Jira User' });
    expect(dumpDatabase(h.db)).not.toContain(JIRA_TOKEN);
    expect(accepted.body).not.toContain(JIRA_TOKEN);
    expect((await alice.get('/api/connectors')).body).not.toContain(JIRA_TOKEN);
  });

  it.each([
    ['an internal address', 'http://169.254.169.254/latest/meta-data'],
    ['a lookalike host', 'https://test.atlassian.net.evil.example'],
  ])('refuses %s as a Jira site without making any request', async (_label, siteUrl) => {
    const response = await connectJira({ siteUrl });
    expect(response.statusCode).toBe(422);
    expect(response.json().error.code).toBe('jira_site_invalid');
    expect(h.jira.requests).toHaveLength(0);
  });

  it('saves an Anthropic key only after Anthropic accepts it, and shows only its last four characters', async () => {
    const malformed = await alice.put('/api/connectors/anthropic', { apiKey: 'not-a-key' });
    expect(malformed.statusCode).toBe(400);
    expect(malformed.json().error.details[0]).toMatchObject({ field: 'apiKey' });

    const rejected = await alice.put('/api/connectors/anthropic', { apiKey: 'sk-ant-api03-revoked' });
    expect(rejected.statusCode).toBe(422);
    expect(rejected.json().error).toMatchObject({ code: 'anthropic_key_rejected', details: [{ field: 'apiKey' }] });
    expect((await connectors()).anthropic).toEqual({ connected: false });

    await connectAnthropic(alice);
    expect((await connectors()).anthropic).toEqual({
      connected: true,
      status: 'active',
      verifiedAt: h.clock.now().toISOString(),
      keyHint: ANTHROPIC_KEY.slice(-4),
    });
    expect(dumpDatabase(h.db)).not.toContain(ANTHROPIC_KEY);
    expect((await alice.get('/api/connectors')).body).not.toContain(ANTHROPIC_KEY);
  });

  it('a body for one service is refused by another, and an unknown service is a 400', async () => {
    const wrongBody = await alice.put('/api/connectors/anthropic', { siteUrl: JIRA_SITE, email: JIRA_EMAIL, apiToken: JIRA_TOKEN });
    expect(wrongBody.statusCode).toBe(400);
    expect((await alice.put('/api/connectors/github', { token: 'x' })).statusCode).toBe(400);
  });

  it('disconnecting removes the credential', async () => {
    await connectAnthropic(alice);
    expect((await alice.delete('/api/connectors/anthropic')).statusCode).toBe(204);
    expect((await connectors()).anthropic).toEqual({ connected: false });
    expect(h.db.prepare('SELECT COUNT(*) AS n FROM connections').get()).toEqual({ n: 0 });
  });

  it("one workspace's connections are invisible to another", async () => {
    await connectJira();
    await connectAnthropic(alice);
    const bob = await signUp(h, 'bob@globex.example');
    expect((await bob.get('/api/connectors')).json()).toEqual({ jira: { connected: false }, anthropic: { connected: false } });
    expect((await bob.delete('/api/connectors/jira')).statusCode).toBe(204);
    expect((await connectors()).jira).toMatchObject({ connected: true });
  });
});
