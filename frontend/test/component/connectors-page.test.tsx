import type { ApiErrorBody } from '@identityhub/contract';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { renderApp } from '../helpers/render';
import { baseHandlers, server } from '../helpers/server';

async function anthropicCard() {
  const heading = await screen.findByRole('heading', { name: 'Anthropic' });
  return within(heading.closest('[aria-labelledby="connector-anthropic-title"]') as HTMLElement);
}

describe('connectors page', () => {
  it('connects Anthropic: a rejected key is shown on the field, an accepted one shows only its last four characters', async () => {
    const sent: unknown[] = [];
    server.use(
      ...baseHandlers({ anthropic: { connected: false } }),
      http.put('*/api/connectors/anthropic', async ({ request }) => {
        const body = (await request.json()) as { apiKey: string };
        sent.push(body);
        if (body.apiKey.endsWith('revoked')) {
          const message = "Anthropic didn't accept that API key. Check it and try again.";
          const error: ApiErrorBody = { error: { code: 'anthropic_key_rejected', message, details: [{ field: 'apiKey', message }] } };
          return HttpResponse.json(error, { status: 422 });
        }
        return HttpResponse.json({ connected: true, status: 'active', verifiedAt: '2026-12-04T10:00:00.000Z', keyHint: '1234' });
      }),
    );
    const { user } = renderApp('/connectors');
    const card = await anthropicCard();
    const key = card.getByLabelText('API key');

    await user.type(key, 'not-a-key');
    await user.click(card.getByRole('button', { name: 'Connect Anthropic' }));
    expect(await card.findByText('An Anthropic API key starts with sk-ant-')).toBeInTheDocument();
    expect(sent).toEqual([]);

    await user.clear(key);
    await user.type(key, 'sk-ant-api03-revoked');
    await user.click(card.getByRole('button', { name: 'Connect Anthropic' }));
    expect(await card.findByText("Anthropic didn't accept that API key. Check it and try again.")).toBeInTheDocument();

    await user.clear(key);
    await user.type(key, 'sk-ant-api03-good-1234');
    await user.click(card.getByRole('button', { name: 'Connect Anthropic' }));
    expect(await card.findByText('sk-ant-…1234')).toBeInTheDocument();
    expect(card.queryByLabelText('API key')).not.toBeInTheDocument();
  });

  it('asks to reconnect a service that rejected its stored credential, keeping the other one as it is', async () => {
    server.use(
      ...baseHandlers({
        anthropic: { connected: true, status: 'invalid', verifiedAt: '2026-12-01T10:00:00.000Z', keyHint: 'wxyz' },
      }),
    );
    renderApp('/connectors');
    const card = await anthropicCard();

    expect(card.getByRole('alert')).toHaveTextContent('Anthropic rejected the saved credentials');
    expect(card.getByRole('button', { name: 'Reconnect Anthropic' })).toBeInTheDocument();
    const jira = within(screen.getByRole('heading', { name: 'Jira' }).closest('[aria-labelledby="connector-jira-title"]') as HTMLElement);
    expect(jira.getByText('Connected')).toBeInTheDocument();
    expect(jira.queryByRole('alert')).not.toBeInTheDocument();
  });
});
