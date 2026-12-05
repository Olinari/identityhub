import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createHarness,
  dumpDatabase,
  signUpWithJira,
  type Browser,
  type Harness,
} from '../helpers/harness';

// Fake credentials in real formats. None of these are live.
const AWS_KEY = 'AKIAIOSFODNN7EXAMPLE';
const GITHUB_TOKEN = 'ghp_aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789';

describe('secret masking, end to end', () => {
  let h: Harness;
  let alice: Browser;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithJira(h, 'alice@example.com');
  });
  afterEach(() => h.close());

  it('a secret pasted into a finding never reaches Jira or the database', async () => {
    const response = await alice.post('/api/findings', {
      projectKey: 'SEC',
      title: `Exposed key ${AWS_KEY} in build logs`,
      description: `Found in CI output:\nAWS_ACCESS_KEY_ID=${AWS_KEY}\nGITHUB_TOKEN=${GITHUB_TOKEN}\nSeen twice: ${AWS_KEY}`,
      identity: 'ci-deployer',
      findingType: 'exposed_secret',
    });
    expect(response.statusCode).toBe(201);

    const sentToJira = JSON.stringify(h.jira.requests);
    expect(sentToJira).not.toContain(AWS_KEY);
    expect(sentToJira).not.toContain(GITHUB_TOKEN);
    const issue = h.jira.createdIssues[0]!.body.fields;
    expect(issue.summary).toBe('Exposed key [AWS access key ••••MPLE] in build logs');
    expect(JSON.stringify(issue.description)).toContain('[GitHub token ••••6789]');

    const stored = dumpDatabase(h.db);
    expect(stored).not.toContain(AWS_KEY);
    expect(stored).not.toContain(GITHUB_TOKEN);

    expect(response.body).not.toContain(AWS_KEY);
    expect(response.json().finding.title).toBe('Exposed key [AWS access key ••••MPLE] in build logs');
    expect(response.json().redactions).toEqual([
      { type: 'aws_access_key_id', label: 'AWS access key', field: 'title', count: 1 },
      { type: 'aws_access_key_id', label: 'AWS access key', field: 'description', count: 2 },
      { type: 'github_token', label: 'GitHub token', field: 'description', count: 1 },
    ]);
  });

});
