import type { AnthropicConnectionDto, DigestSettingsDto } from '@identityhub/contract';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../helpers/render';
import { baseHandlers, server } from '../helpers/server';

const off: DigestSettingsDto = { enabled: false, projectKey: null, intervalHours: 6, lastRun: null };
const on: DigestSettingsDto = { ...off, enabled: true, projectKey: 'SEC' };

function digestHandlers(
  initial: DigestSettingsDto,
  options: { onSave?: (body: unknown) => void; anthropic?: AnthropicConnectionDto } = {},
) {
  let settings = initial;
  return [
    ...baseHandlers({ anthropic: options.anthropic }),
    http.get('*/api/api-keys', () => HttpResponse.json({ apiKeys: [] })),
    http.get('*/api/digest', () => HttpResponse.json(settings)),
    http.put('*/api/digest', async ({ request }) => {
      const body = (await request.json()) as { enabled: boolean; projectKey: string | null };
      options.onSave?.(body);
      settings = { ...settings, ...body };
      return HttpResponse.json(settings);
    }),
    http.post('*/api/digest/run', () => {
      settings = {
        ...settings,
        lastRun: {
          at: new Date().toISOString(),
          outcome: 'filed',
          postTitle: 'Rotating machine credentials',
          postUrl: 'https://blog.example/blog/rotating-machine-credentials',
          issueKey: 'SEC-14',
          issueUrl: 'https://example.atlassian.net/browse/SEC-14',
          error: null,
        },
      };
      return HttpResponse.json(settings);
    }),
  ];
}

async function digestCard() {
  return within((await screen.findByRole('heading', { name: 'Settings' })).closest('[aria-labelledby="digest-title"]') as HTMLElement);
}

describe('blog digest page', () => {
  it("won't turn on without a project", async () => {
    const saved: unknown[] = [];
    server.use(...digestHandlers(off, { onSave: (body) => saved.push(body) }));
    const { user } = renderApp('/digest');
    const digest = await digestCard();

    expect(digest.queryByRole('button', { name: 'Check now' })).not.toBeInTheDocument();
    await user.click(digest.getByRole('checkbox', { name: /File new posts automatically/ }));
    await user.click(digest.getByRole('button', { name: 'Save' }));

    expect(await digest.findByText('Choose the project digest tickets go to')).toBeInTheDocument();
    expect(saved).toEqual([]);
  });

  it('Check now files the newest post and links its ticket; turning it off is saved', async () => {
    const saved: unknown[] = [];
    server.use(...digestHandlers(on, { onSave: (body) => saved.push(body) }));
    const { user } = renderApp('/digest');
    const digest = await digestCard();

    expect(digest.getByText('Not checked yet.')).toBeInTheDocument();
    await user.click(digest.getByRole('button', { name: 'Check now' }));
    expect(await digest.findByText('“Rotating machine credentials”')).toBeInTheDocument();
    expect(digest.getByRole('link', { name: 'View SEC-14 in Jira (opens in a new tab)' })).toHaveAttribute(
      'href',
      'https://example.atlassian.net/browse/SEC-14',
    );

    await user.click(digest.getByRole('checkbox', { name: /File new posts automatically/ }));
    await user.click(digest.getByRole('button', { name: 'Save' }));
    await expect.poll(() => saved).toEqual([{ enabled: false, projectKey: 'SEC' }]);
    await expect.poll(() => digest.queryByRole('button', { name: 'Check now' })).toBeNull();
  });

  it("says which connector is missing, and doesn't offer what would fail", async () => {
    server.use(...digestHandlers(off, { anthropic: { connected: false } }));
    renderApp('/digest');
    const digest = await digestCard();

    const missing = screen.getByRole('status');
    expect(within(missing).getByText(/writes the summaries/).closest('li')).toHaveTextContent('Anthropic writes the summaries: not connected');
    expect(within(missing).getByText(/takes the tickets/).closest('li')).toHaveTextContent('Jira takes the tickets: connected');
    expect(within(missing).getByRole('link', { name: 'Go to Connectors' })).toHaveAttribute('href', '/connectors');
    expect(digest.getByRole('checkbox', { name: /File new posts automatically/ })).toBeDisabled();
    expect(digest.queryByRole('button', { name: 'Check now' })).not.toBeInTheDocument();
  });

  it('can still be turned off while a connector needs reconnecting', async () => {
    const saved: unknown[] = [];
    server.use(
      ...digestHandlers(on, {
        onSave: (body) => saved.push(body),
        anthropic: { connected: true, keyHint: 'wxyz', status: 'invalid', verifiedAt: '2026-12-01T10:00:00.000Z' },
      }),
    );
    const { user } = renderApp('/digest');
    const digest = await digestCard();

    expect(screen.getByRole('status')).toHaveTextContent('needs reconnecting');
    expect(digest.queryByRole('button', { name: 'Check now' })).not.toBeInTheDocument();
    await user.click(digest.getByRole('checkbox', { name: /File new posts automatically/ }));
    await user.click(digest.getByRole('button', { name: 'Save' }));
    await expect.poll(() => saved).toEqual([{ enabled: false, projectKey: 'SEC' }]);
  });
});
