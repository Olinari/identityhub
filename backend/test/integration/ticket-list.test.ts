import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, signUpWithJira, type Browser, type Harness } from '../helpers/harness';

describe('listing tickets', () => {
  let h: Harness;
  let alice: Browser;

  beforeEach(async () => {
    h = await createHarness();
    alice = await signUpWithJira(h, 'alice@example.com');
  });
  afterEach(() => h.close());

  const create = async (title: string, severity = 'medium', projectKey = 'SEC') => {
    h.clock.advance(1000);
    const response = await alice.post('/api/findings', { projectKey, title, description: 'd', severity });
    expect(response.statusCode).toBe(201);
    return response.json().finding as { issueKey: string };
  };
  const list = async (query = '') => (await alice.get(`/api/findings?projectKey=SEC${query}`)).json();
  const titles = (body: { findings: { title: string }[] }) => body.findings.map((finding) => finding.title);

  describe('pagination', () => {
    beforeEach(async () => {
      for (let i = 1; i <= 23; i += 1) await create(`Ticket ${i}`);
      await create('In another project', 'medium', 'OPS');
    });

    it('returns 10 per page, newest first, with the total for the project', async () => {
      const first = await list();
      expect(first).toMatchObject({ total: 23, page: 1, pageSize: 10, sort: 'created', order: 'desc' });
      expect(titles(first)).toEqual(Array.from({ length: 10 }, (_, i) => `Ticket ${23 - i}`));

      const third = await list('&page=3');
      expect(titles(third)).toEqual(['Ticket 3', 'Ticket 2', 'Ticket 1']);
      expect(third.total).toBe(23);
    });
  });

  it('shows the status and title Jira has now, and keeps the last known ones, marked stale, when Jira is down', async () => {
    const ticket = await create('Original title');
    const issue = h.jira.issues.get(ticket.issueKey)!;
    issue.state = 'in_progress';
    issue.fields.summary = 'Renamed in Jira';

    const fresh = await list('&refresh=true');
    expect(fresh.statusStale).toBe(false);
    expect(fresh.findings[0]).toMatchObject({ title: 'Renamed in Jira', status: { name: 'In Progress' } });

    issue.state = 'done';
    h.jira.mode = 'error';
    const stale = await list('&refresh=true');
    expect(stale).toMatchObject({
      total: 1,
      statusStale: true,
      statusStaleReason: "Couldn't reach Jira to check ticket statuses. They are from the last successful check.",
      // Still "In Progress": the change to Done could not be read.
      findings: [{ title: 'Renamed in Jira', status: { name: 'In Progress' } }],
    });
  });
});
