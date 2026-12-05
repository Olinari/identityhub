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

describe('owner and priority', () => {
  let h: Harness;
  let alice: Browser;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithJira(h, 'alice@example.com');
  });
  afterEach(() => h.close());

  const assignCalls = () => h.jira.requests.filter((request) => request.method === 'PUT' && request.path.endsWith('/assignee'));

  it('a scanner names the owner by email: the ticket is assigned to them and gets the priority for its severity', async () => {
    const key = await createApiKey(alice);
    const response = await reportFinding(h, key.secret, {
      ...sampleFinding,
      severity: 'high',
      owner: { email: 'Dana@Example.com' },
    });

    expect(response.statusCode).toBe(201);
    expect(response.json().finding.owner).toEqual({ name: 'Dana Levi', assigned: true });
    const issue = h.jira.issues.get('SEC-1')!;
    expect(issue.fields.priority).toEqual({ name: 'High' });
    expect(issue.fields.assignee).toEqual({ accountId: 'acc-dana' });
    expect(JSON.stringify(issue.fields.description)).toContain('dana@example.com');
  });

  it('an owner Jira does not know still gets a ticket: unassigned, with the owner written in it', async () => {
    const key = await createApiKey(alice);
    const response = await reportFinding(h, key.secret, { ...sampleFinding, owner: { email: 'left@example.com' } });

    expect(response.statusCode).toBe(201);
    expect(response.json().finding.owner).toEqual({ name: 'left@example.com', assigned: false });
    expect(assignCalls()).toHaveLength(0);
    expect(JSON.stringify(h.jira.issues.get('SEC-1')!.fields.description)).toContain('left@example.com');
  });

  it('a person picked in the app is assigned; an app account is never taken as an owner', async () => {
    const picked = await alice.post('/api/findings', { ...sampleFinding, owner: { accountId: 'acc-dana' } });
    expect(picked.statusCode).toBe(201);
    expect(picked.json().finding.owner).toEqual({ name: 'Dana Levi', assigned: true });

    const bot = await alice.post('/api/findings', {
      ...sampleFinding,
      identity: 'svc-other',
      owner: { accountId: 'acc-bot' },
    });
    expect(bot.statusCode).toBe(201);
    expect(bot.json().finding.owner).toEqual({ name: 'acc-bot', assigned: false });
    expect(assignCalls()).toHaveLength(1);
  });

  it('maps critical to Highest, and sets no priority where the create screen has no priority field', async () => {
    await alice.post('/api/findings', { ...sampleFinding, severity: 'critical' });
    expect(h.jira.issues.get('SEC-1')!.fields.priority).toEqual({ name: 'Highest' });

    const ops = await alice.post('/api/findings', { ...sampleFinding, projectKey: 'OPS' });
    expect(ops.statusCode).toBe(201);
    expect(h.jira.issues.get('OPS-1')!.fields.priority).toBeUndefined();
  });

  it('without an owner, nothing is looked up or assigned', async () => {
    const response = await alice.post('/api/findings', sampleFinding);
    expect(response.json().finding.owner).toBeNull();
    expect(h.jira.requests.some((request) => request.path.includes('/user/assignable/search'))).toBe(false);
    expect(assignCalls()).toHaveLength(0);
  });

  it('the owner is part of the request: a resent request replays, another owner under the same key is refused', async () => {
    const key = await createApiKey(alice);
    const body = { ...sampleFinding, owner: { email: 'dana@example.com' } };
    const headers = { 'idempotency-key': 'scan-42' };

    expect((await reportFinding(h, key.secret, body, headers)).statusCode).toBe(201);
    const again = await reportFinding(h, key.secret, body, headers);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ replayed: true, finding: { owner: { name: 'Dana Levi', assigned: true } } });

    const otherOwner = await reportFinding(h, key.secret, { ...body, owner: { email: 'dan@example.com' } }, headers);
    expect(otherOwner.statusCode).toBe(422);
  });

  it('refuses an owner that is not an email or an account id', async () => {
    const key = await createApiKey(alice);
    const response = await reportFinding(h, key.secret, { ...sampleFinding, owner: { email: 'not-an-email' } });
    expect(response.statusCode).toBe(400);
  });

  it('the people picker lists people who can be assigned in the project, not app accounts', async () => {
    const response = await alice.get('/api/jira/projects/SEC/people?query=d');
    expect(response.statusCode).toBe(200);
    expect(response.json().people).toEqual([
      { accountId: 'acc-dana', name: 'Dana Levi' },
      { accountId: 'acc-dan', name: 'Dan Cohen' },
    ]);
  });
});
