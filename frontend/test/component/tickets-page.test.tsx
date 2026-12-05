import type { CreateFindingResponse, FindingDto } from '@identityhub/contract';
import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../helpers/render';
import { apiError, baseHandlers, listFor, makeFinding, server, signedInHandlers } from '../helpers/server';

/** Opens the create dialog from the toolbar and returns it. */
async function openCreateDialog(user: UserEvent) {
  // The first one is the toolbar button; an empty table offers a second.
  const [toolbarButton] = await screen.findAllByRole('button', { name: 'Create ticket' });
  await user.click(toolbarButton!);
  return screen.findByRole('dialog', { name: /Create ticket in SEC/ });
}

/** The notice above the table that reports the last create. */
function outcomeNotice() {
  const notice = screen.getByRole('button', { name: 'Dismiss' }).closest('[role="status"]');
  if (!(notice instanceof HTMLElement)) throw new Error('No outcome notice on screen');
  return within(notice);
}

function created(finding: FindingDto, overrides: Partial<CreateFindingResponse> = {}): CreateFindingResponse {
  return { finding, deduplicated: false, replayed: false, commentAdded: false, redactions: [], ...overrides };
}

describe('tickets page', () => {
  it('offers to connect Jira instead of the table when Jira is not connected', async () => {
    server.use(...signedInHandlers({ connection: { connected: false } }));
    renderApp('/');

    expect(await screen.findByText('Connect Jira to start reporting findings')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Connect Jira' })).toHaveAttribute('href', '/connectors');
    expect(screen.queryByRole('button', { name: 'Create ticket' })).not.toBeInTheDocument();
  });

  it('creates a ticket from the dialog: the dialog closes, the result is shown and the row appears', async () => {
    const rows: FindingDto[] = [];
    const newTicket = makeFinding({ id: 'finding-13', issueKey: 'SEC-13', issueUrl: 'https://example.atlassian.net/browse/SEC-13', title: 'Exposed key in build log' });
    let sent: { body: unknown; idempotencyKey: string | null } | null = null;
    server.use(
      ...baseHandlers(),
      http.get('*/api/findings', ({ request }) => listFor(request, rows)),
      http.post('*/api/findings', async ({ request }) => {
        sent = { body: await request.json(), idempotencyKey: request.headers.get('Idempotency-Key') };
        rows.unshift(newTicket);
        return HttpResponse.json(
          created(newTicket, {
            redactions: [{ type: 'aws_access_key_id', label: 'AWS access key', field: 'description', count: 1 }],
          }),
          { status: 201 },
        );
      }),
    );
    const { user } = renderApp('/?project=SEC');

    const dialog = await openCreateDialog(user);
    // Focus starts in the first field.
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveFocus();
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Exposed key in build log');
    await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'Found AKIAIOSFODNN7EXAMPLE in job 42.');
    await user.click(within(dialog).getByRole('button', { name: 'Create ticket' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toMatchObject({
      body: { projectKey: 'SEC', title: 'Exposed key in build log', severity: 'medium', findingType: 'other' },
    });
    expect(sent!.idempotencyKey).toMatch(/^[0-9a-f-]{32,36}$/);

    const notice = outcomeNotice();
    expect(notice.getByText(/Ticket SEC-13 created\./)).toBeInTheDocument();
    expect(notice.getByText(/1 AWS access key was masked before sending to Jira\./)).toBeInTheDocument();
    expect(notice.getByRole('link', { name: 'View SEC-13 in Jira (opens in a new tab)' })).toHaveAttribute(
      'href',
      'https://example.atlassian.net/browse/SEC-13',
    );
    // The list was refetched, not edited by hand.
    expect(await screen.findByRole('link', { name: 'Exposed key in build log (opens in a new tab)' })).toBeInTheDocument();
    // Focus is back on the button that opens the dialog, and the form is empty for the next ticket.
    expect(screen.getByRole('button', { name: 'Create ticket' })).toHaveFocus();
    const reopened = await openCreateDialog(user);
    expect(within(reopened).getByRole('textbox', { name: 'Title' })).toHaveValue('');
  });

  it('keeps the dialog open with the typed text when creating fails, and keeps it across close and reopen', async () => {
    server.use(
      ...signedInHandlers({ findings: [makeFinding()] }),
      http.post('*/api/findings', () => apiError(502, 'jira_unreachable', "Couldn't reach Jira. Nothing was created.")),
    );
    const { user } = renderApp('/?project=SEC');

    const dialog = await openCreateDialog(user);
    await user.type(within(dialog).getByRole('textbox', { name: 'Title' }), 'Stale Service Account: svc-deploy-prod');
    await user.type(within(dialog).getByRole('textbox', { name: 'Description' }), 'No activity for 120 days.');
    await user.click(within(dialog).getByRole('button', { name: 'Create ticket' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent("Couldn't reach Jira. Nothing was created.");
    expect(screen.getByRole('dialog', { name: /Create ticket in SEC/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Title' })).toHaveValue('Stale Service Account: svc-deploy-prod');
    expect(within(dialog).getByRole('button', { name: 'Create ticket' })).toBeEnabled();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const reopened = await openCreateDialog(user);
    expect(within(reopened).getByRole('textbox', { name: 'Description' })).toHaveValue('No activity for 120 days.');
  });
});
