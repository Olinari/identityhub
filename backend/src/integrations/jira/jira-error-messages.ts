import { AppError } from '../../errors/app-error';
import { JiraError } from './jira-client';

/** The one place that words Jira failures, so every screen and API client gets the same explanation. */
export function toAppError(error: unknown, context: { projectKey?: string } = {}): unknown {
  if (!(error instanceof JiraError)) return error;
  const project = context.projectKey;

  if (error.kind === 'timeout') {
    return new AppError('upstream_timeout', 'jira_timeout', 'Jira took too long to respond. Nothing was created. Try again.');
  }
  if (error.kind === 'network') {
    return new AppError('upstream_failed', 'jira_unreachable', "Couldn't reach Jira. Nothing was created. Try again in a moment.");
  }

  switch (error.status) {
    case 401:
      return new AppError(
        'conflict',
        'jira_credentials_invalid',
        'Jira rejected the saved credentials. Reconnect Jira on the Connectors page.',
      );
    case 403:
      return new AppError(
        'rejected',
        'jira_forbidden',
        project
          ? `Your Jira account can't create issues in ${project}.`
          : "Your Jira account doesn't have permission to do that.",
      );
    case 404:
      return new AppError(
        'rejected',
        'jira_project_not_found',
        project ? `Project ${project} wasn't found in your Jira site.` : "Jira couldn't find what was requested.",
      );
    case 400: {
      const fields = Object.keys(error.payload?.errors ?? {});
      const message =
        fields.length > 0
          ? `This project requires fields IdentityHub doesn't set: ${fields.join(', ')}.`
          : (error.payload?.errorMessages?.[0] ?? 'Jira rejected the request.');
      return new AppError('rejected', 'jira_rejected', message);
    }
    case 429:
      return new AppError(
        'upstream_failed',
        'jira_rate_limited',
        'Jira is rate limiting requests. Try again in a minute.',
        undefined,
        error.retryAfterSeconds ? { 'retry-after': String(error.retryAfterSeconds) } : undefined,
      );
    default:
      return new AppError('upstream_failed', 'jira_unavailable', 'Jira returned an unexpected error. Nothing was created.');
  }
}
