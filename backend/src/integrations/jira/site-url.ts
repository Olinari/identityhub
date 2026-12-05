import { AppError } from '../../errors/app-error';

const ATLASSIAN_HOST = /^[a-z0-9][a-z0-9-]{0,61}\.atlassian\.net$/;

/**
 * SSRF guard: the server calls this user-typed URL. Only https://<name>.atlassian.net is accepted, parsed
 * (never substring-matched), and what's stored is rebuilt from the parsed host.
 */
export function normalizeJiraSiteUrl(input: string): string {
  const invalid = (message: string) =>
    new AppError('rejected', 'jira_site_invalid', message, [{ field: 'siteUrl', message }]);

  const trimmed = input.trim();
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw invalid('Enter your Jira site address, for example https://your-team.atlassian.net');
  }

  if (url.protocol !== 'https:') {
    throw invalid('The Jira site address must start with https://');
  }
  if (url.username || url.password || url.port) {
    throw invalid('The Jira site address must not include a username, password or port.');
  }
  const host = url.hostname.toLowerCase();
  if (!ATLASSIAN_HOST.test(host)) {
    throw invalid('Only Jira Cloud sites are supported. The address should look like https://your-team.atlassian.net');
  }
  return `https://${host}`;
}
