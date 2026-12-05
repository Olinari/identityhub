import type { AppError } from './app-error';

export function staleReason(error: AppError): string {
  switch (error.code) {
    case 'jira_not_connected':
      return "Jira is not connected, so ticket statuses can't be checked.";
    case 'jira_credentials_invalid':
      return "Jira rejected the saved credentials, so ticket statuses can't be checked. Reconnect Jira in Settings.";
    case 'jira_rate_limited':
      return 'Jira is rate limiting requests. Statuses are from the last successful check.';
    default:
      return "Couldn't reach Jira to check ticket statuses. They are from the last successful check.";
  }
}
