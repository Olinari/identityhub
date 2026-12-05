import { AppError, type ErrorKind } from './app-error';

export const ticketErrors = {
  createUnconfirmed: (kind: ErrorKind, retrySafe: boolean) =>
    new AppError(
      kind,
      'jira_create_unconfirmed',
      retrySafe
        ? "Jira didn't confirm whether the ticket was created. Try again: IdentityHub checks Jira first, so retrying won't create a duplicate."
        : "Jira didn't confirm whether the ticket was created. Check the tickets list before trying again: if Jira created it, it will appear there.",
    ),
  stillUnconfirmed: () =>
    new AppError(
      'conflict',
      'ticket_creation_unconfirmed',
      "Another attempt to create this ticket is still in progress or didn't get an answer from Jira, and Jira hasn't shown the ticket yet. Try again in a couple of minutes.",
    ),
};
