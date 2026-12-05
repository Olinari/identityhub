import { connectJiraSchema } from '@identityhub/contract';
import { z } from 'zod';
import { JiraClient, JiraError } from '../jira/jira-client';
import { toAppError } from '../jira/jira-error-messages';
import { normalizeJiraSiteUrl } from '../jira/site-url';
import { AppError, errors } from '../../errors/app-error';
import type { Connector, JiraSettings } from './connector';

export function createJiraConnector(options: { timeoutMs: number }): Connector<'jira'> {
  const clientFor = (settings: { siteUrl: string; accountEmail: string }, apiToken: string) =>
    new JiraClient(
      { siteUrl: settings.siteUrl, email: settings.accountEmail, apiToken },
      { timeoutMs: options.timeoutMs },
    );

  return {
    provider: 'jira',
    inputSchema: connectJiraSchema,
    settingsSchema: z.object({ siteUrl: z.string(), accountEmail: z.string(), displayName: z.string() }),

    async verify(input) {
      const siteUrl = normalizeJiraSiteUrl(input.siteUrl);
      let displayName: string;
      try {
        ({ displayName } = await clientFor({ siteUrl, accountEmail: input.email }, input.apiToken).getMyself());
      } catch (error) {
        throw connectError(error, new URL(siteUrl).host);
      }
      const settings: JiraSettings = { siteUrl, accountEmail: input.email, displayName };
      return { settings, secret: input.apiToken };
    },

    client: (settings, secret) => clientFor(settings, secret),
    rejectsCredential: (error) => error instanceof JiraError && error.status === 401,
    toAppError: (error, context) => toAppError(error, context),
    notConnected: () => errors.jiraNotConnected(),
    credentialInvalid: () => toAppError(new JiraError('http', 401, undefined)) as AppError,
    describe: (base, { siteUrl, accountEmail, displayName }) => ({ ...base, siteUrl, accountEmail, displayName }),
  };
}

/** Connecting has its own wording: the user needs to know which of the form's fields is wrong. */
function connectError(error: unknown, host: string): unknown {
  if (!(error instanceof JiraError)) return error;
  if (error.kind === 'timeout') {
    return new AppError('upstream_timeout', 'jira_timeout', `${host} took too long to respond. Try again.`);
  }
  if (error.kind === 'network') {
    return new AppError('upstream_failed', 'jira_unreachable', `Couldn't reach ${host}. Check the site address and try again.`);
  }
  if (error.status === 401 || error.status === 403) {
    const message = "Jira didn't accept that email and API token. Check both and try again.";
    return new AppError('rejected', 'jira_credentials_rejected', message, [{ field: 'apiToken', message }]);
  }
  if (error.status === 404 || (error.status !== undefined && error.status >= 300 && error.status < 400)) {
    const message = `We couldn't find a Jira site at ${host}. Check the address.`;
    return new AppError('rejected', 'jira_site_not_found', message, [{ field: 'siteUrl', message }]);
  }
  return new AppError('upstream_failed', 'jira_unavailable', 'Jira returned an unexpected error. Nothing was saved.');
}
