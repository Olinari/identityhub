import { screen, waitFor, within } from '@testing-library/react';
import { http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../helpers/render';
import { apiError, baseHandlers, FIXED_NOW, hoursAgo, listFor, makeFinding, makeFindings, server } from '../helpers/server';

describe('tickets table', () => {
  // These tests read relative times ("3 minutes ago", "a moment ago"). Only
  // Date is frozen: React, MSW, user-event and waitFor keep real timers.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FIXED_NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows severity, title link, relative time, Jira status and the row range', async () => {
    const page = [
      makeFinding({ id: 'a', issueKey: 'SEC-27', issueUrl: 'https://example.atlassian.net/browse/SEC-27', title: 'Exposed AWS key in repo', severity: 'critical', status: { name: 'In Progress', category: 'in_progress' } }),
      makeFinding({ id: 'b', issueKey: 'SEC-26', title: 'Overprivileged key: ci-runner', severity: 'high', createdAt: hoursAgo(2), status: { name: 'Done', category: 'done' } }),
      makeFinding({ id: 'c', issueKey: 'SEC-25', title: 'Stale account: svc-legacy', severity: 'low', createdAt: hoursAgo(26), status: null }),
      ...makeFindings(7).map((finding, index) => ({ ...finding, id: `rest-${index}`, issueKey: `SEC-${10 + index}` })),
    ];
    server.use(
      ...baseHandlers(),
      http.get('*/api/findings', ({ request }) => listFor(request, page, { total: 27 })),
    );
    renderApp('/?project=SEC');

    // The card is titled with the project's name, not its key.
    expect(await screen.findByRole('heading', { name: /Recent tickets · NHI Findings/ })).toBeInTheDocument();

    const critical = (await screen.findByRole('link', { name: 'Exposed AWS key in repo (opens in a new tab)' })).closest('tr')!;
    expect(within(critical).getByText('Critical')).toBeInTheDocument();
    expect(within(critical).getByText('3 minutes ago')).toBeInTheDocument();
    expect(within(critical).getByText('In Progress')).toBeInTheDocument();
    const jiraLink = within(critical).getByRole('link', { name: 'View SEC-27 in Jira (opens in a new tab)' });
    expect(jiraLink).toHaveAttribute('href', 'https://example.atlassian.net/browse/SEC-27');
    expect(jiraLink).toHaveAttribute('target', '_blank');
    expect(jiraLink).toHaveAttribute('rel', 'noopener noreferrer');

    const high = screen.getByRole('link', { name: 'Overprivileged key: ci-runner (opens in a new tab)' }).closest('tr')!;
    expect(within(high).getByText('High')).toBeInTheDocument();
    expect(within(high).getByText('2 hours ago')).toBeInTheDocument();
    expect(within(high).getByText('Done')).toBeInTheDocument();

    const unchecked = screen.getByRole('link', { name: 'Stale account: svc-legacy (opens in a new tab)' }).closest('tr')!;
    expect(within(unchecked).getByText('Yesterday')).toBeInTheDocument();
    expect(within(unchecked).getByText('Not checked yet')).toBeInTheDocument();

    expect(screen.getByText('Rows 1–10 of 27 · sorted by Created, newest first')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Created' })).toHaveAttribute('aria-sort', 'descending');
    expect(screen.getByRole('columnheader', { name: 'Severity' })).toHaveAttribute('aria-sort', 'none');
  });

  it('keeps the last list on screen, marked as stale, when a refresh fails', async () => {
    let refreshRequests = 0;
    server.use(
      ...baseHandlers(),
      http.get('*/api/findings', ({ request }) => {
        if (new URL(request.url).searchParams.get('refresh') === 'true') {
          refreshRequests += 1;
          return apiError(502, 'jira_unreachable', "Couldn't reach Jira.");
        }
        return listFor(request, makeFindings(3));
      }),
    );
    const { user } = renderApp('/?project=SEC');

    expect(await screen.findByRole('link', { name: 'Finding number 1 (opens in a new tab)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    expect(await screen.findByText(/Couldn't refresh\. Showing the list from a moment ago\./)).toBeInTheDocument();
    // The rows are still there, and the user can try again.
    expect(screen.getByRole('link', { name: 'Finding number 1 (opens in a new tab)' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(4);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(refreshRequests).toBe(2));
  });
});
