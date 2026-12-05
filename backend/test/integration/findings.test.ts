import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createHarness,
  sampleFinding,
  signUpWithJira,
  type Browser,
  type Harness,
} from '../helpers/harness';

describe('creating findings', () => {
  let h: Harness;
  let alice: Browser;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithJira(h, 'alice@example.com');
  });
  afterEach(() => h.close());

  it('creates a Jira issue with the right fields and returns a link to it', async () => {
    const response = await alice.post('/api/findings', sampleFinding);

    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({
      deduplicated: false,
      replayed: false,
      redactions: [],
      finding: {
        projectKey: 'SEC',
        issueKey: 'SEC-1',
        issueUrl: 'https://test.atlassian.net/browse/SEC-1',
        title: sampleFinding.title,
        identity: 'svc-deploy-prod',
        findingType: 'stale',
        occurrenceCount: 1,
        source: 'ui',
      },
    });

    const [issue] = h.jira.createdIssues;
    expect(issue!.body.fields).toMatchObject({
      project: { key: 'SEC' },
      // "Task" is preferred over the project's other types; sub-tasks are never used.
      issuetype: { id: '10012' },
      summary: sampleFinding.title,
      labels: [
        'identityhub-nhi',
        'nhi-stale',
        'severity-medium',
        `identityhub-ref-${response.json().finding.id}`,
      ],
    });
    const description = JSON.stringify(issue!.body.fields.description);
    expect(issue!.body.fields.description).toMatchObject({ type: 'doc', version: 1 });
    expect(description).toContain('svc-deploy-prod');
    expect(description).toContain('No activity for 180 days.');
    expect(description).toContain('alice@example.com via IdentityHub web app');
  });

  it('validates input and names each bad field', async () => {
    const response = await alice.post('/api/findings', {
      projectKey: 'not a key',
      title: '',
      findingType: 'imaginary',
      severity: 'catastrophic',
      assignee: 'someone',
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe('validation_failed');
    const fields = response.json().error.details.map((detail: { field: string }) => detail.field);
    expect(fields).toEqual(
      expect.arrayContaining(['projectKey', 'title', 'description', 'findingType', 'severity', 'assignee']),
    );
    expect(h.jira.createdIssues).toHaveLength(0);
  });

  it('refuses an unknown project with a message that names it', async () => {
    const response = await alice.post('/api/findings', { ...sampleFinding, projectKey: 'NOPE' });
    expect(response.statusCode).toBe(422);
    expect(response.json().error).toMatchObject({
      code: 'jira_project_not_found',
      message: "Project NOPE wasn't found in your Jira site.",
    });
    expect(h.jira.createdIssues).toHaveLength(0);
  });
});
