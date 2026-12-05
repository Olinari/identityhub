import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createApiKey,
  createHarness,
  reportFinding,
  sampleFinding,
  signUpWithJira,
  type Browser,
  type Harness,
} from '../helpers/harness';

const HOUR = 60 * 60 * 1000;

describe('repeat findings', () => {
  let h: Harness;
  let alice: Browser;
  let apiKey: string;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithJira(h, 'alice@example.com');
    apiKey = (await createApiKey(alice, { allowedProjects: '*' })).secret;
  });
  afterEach(() => h.close());

  const report = (overrides: Record<string, string> = {}) =>
    reportFinding(h, apiKey, { ...sampleFinding, ...overrides });

  it('a repeat while the ticket is open adds a comment instead of a second ticket', async () => {
    const first = await report();
    h.clock.advance(HOUR);
    const second = await report();

    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toMatchObject({
      deduplicated: true,
      replayed: false,
      commentAdded: true,
      finding: { id: first.json().finding.id, issueKey: 'SEC-1', occurrenceCount: 2 },
    });
    expect(second.json().finding.lastSeenAt).toBe(h.clock.now().toISOString());

    expect(h.jira.createdIssues).toHaveLength(1);
    expect(h.jira.comments).toHaveLength(1);
    expect(h.jira.comments[0]!.issueKey).toBe('SEC-1');
    expect(JSON.stringify(h.jira.comments[0]!.body)).toContain('Seen again by IdentityHub on 2026-06-01 (report 2');
  });

  it('a repeat after the ticket was closed opens a new ticket that points at the old one', async () => {
    await report();
    h.jira.issues.get('SEC-1')!.state = 'done';

    const again = await report();

    expect(again.statusCode).toBe(201);
    expect(again.json()).toMatchObject({ deduplicated: false, finding: { issueKey: 'SEC-2', occurrenceCount: 1 } });
    expect(JSON.stringify(h.jira.createdIssues[1]!.body.fields.description)).toContain('SEC-1 (closed)');
    expect(h.jira.comments).toHaveLength(0);

    // The new ticket is now the one repeats attach to.
    const third = await report();
    expect(third.json()).toMatchObject({ deduplicated: true, finding: { issueKey: 'SEC-2' } });
  });

});
