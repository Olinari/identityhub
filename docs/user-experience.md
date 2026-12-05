# User experience

Who uses this, what they see in every state, and what the messages say. How the frontend implements these states is in [frontend.md](frontend.md).

There are two kinds of user:

- **A security engineer** triaging NHI findings, who connects Jira once and files or reviews tickets in the app.
- **A scanner or pipeline**, which reports findings through the API, often the same ones every night.

Both need to trust that a ticket exists when the app says it does, that nothing was created when it says so, and that repeating themselves won't flood Jira.

## Every state, not just success

| Situation | Behaviour |
|---|---|
| Jira not connected | Tickets page shows an empty state with a "Connect Jira" action |
| Connection went invalid | Banner with "Reconnect"; "Create ticket" disabled with the reason |
| No project chosen | Empty state asking for one; "Create ticket" disabled with the reason |
| Projects loading / none / search has no match | Skeleton / explanation / "No project matches", with an option to use a typed key |
| Tickets loading | Skeleton rows under the real headers |
| No tickets yet | "No tickets yet" with a "Create ticket" button that opens the dialog |
| Changing page, sort or project | The current rows stay, dimmed, until the next view is ready |
| Refresh or refetch failed | Last list stays, marked stale, with "Try again" |
| Jira statuses could not be read | Rows stay; notice with the reason and that statuses may be out of date |
| Submitting | Button shows progress, form locked; Escape, Cancel and the backdrop do not close the dialog |
| Create failed | Dialog stays open, typed text kept, error on the field or as an inline alert |
| Create succeeded | Dialog closes, focus returns to "Create ticket", toast plus a dismissible notice with "View in Jira", list refetched |
| Repeat of an open finding | "SEC-12 is already open for svc-deploy-prod. We added a note instead of a new ticket. Seen N times so far." |
| Secret detected while typing | Inline warning naming the secret type. Submit stays enabled |
| Secret masked on submit | The notice adds "1 AWS access key was masked before sending to Jira" |
| Ticket reported more than once | The row shows "seen 5 times" under the title |
| Session expired | Redirect to login with a notice, return to the same page after |
| New API key | Project list and expiry chosen first. Key shown once with copy button and a clear "you won't see this again" |

## Error messages

Every message says what happened and, where there is one, what to do next. The UI never shows a status code or an exception, and the API returns the same message in its error body, so a person reading a scanner's log gets the same explanation as a person in the app.

What the user reads when Jira refuses or fails:

| Jira | Message |
|---|---|
| 401 | "Jira rejected the saved credentials. Reconnect Jira on the Connectors page." The connection is marked invalid |
| 403 | "Your Jira account can't create issues in <project>." |
| 404 project | "Project <key> wasn't found in your Jira site." |
| 400 field errors | "This project requires fields IdentityHub doesn't set: <names>." |
| 429 | "Jira is rate limiting requests. Try again in a minute." |
| timeout / 5xx before the create was sent | "Couldn't reach Jira. Nothing was created." |
| timeout / 5xx on the create itself | "Jira didn't confirm whether the ticket was created." It may exist, see below |

**"Nothing was created" is only said when it is true.** If Jira received the create request and the answer was lost, the ticket may exist. The message says the outcome is unconfirmed and that retrying is safe, because IdentityHub checks Jira before creating again. When the request carried no idempotency key or identity, so a retry can't be matched to it, the message says to check the tickets list first instead. How the outcome is settled is in [design.md](design.md#creating-a-ticket-the-intent-is-saved-first).

Connecting Jira has its own wording, because the user is looking at a form with three fields and needs to know which one is wrong: an address that isn't a Jira Cloud site, a site that doesn't exist, or an email and token Jira won't accept.

## Noisy scanners: repeat findings

A scanner that runs nightly reports the same stale account every night. Without handling that, every run produces a new ticket, and the team learns to ignore them.

- A finding can carry an `identity` (for example `svc-deploy-prod`) and a `findingType` (`stale`, `overprivileged`, `expiring_credential`, `exposed_secret`, `other`).
- Fingerprint = tenant + project + normalized identity + finding type. Findings without an identity are never deduplicated.
- On a repeat, IdentityHub asks Jira for the existing ticket's current status:
  - **Still open:** no new ticket. A "seen again" comment is added, the count goes up, and the existing ticket comes back with `"deduplicated": true`.
  - **Done or deleted:** a new ticket is created that points to the previous one. The problem came back after someone closed it, and that is new information.
- Comments are limited to one per ticket per 24 hours; the count always updates. A comment on every report would only move the noise from the ticket list into people's inboxes.
- Reports of the same problem are processed one at a time, so two simultaneous reports create one ticket.
- The same logic applies to the web form and the public API.

This is a different problem from idempotency. An idempotency key says "this is the same request, sent again". A fingerprint says "this is the same problem, reported again".

## The tickets list

The table shows what this workspace created in the selected project: severity, title, created time and current Jira status, 10 rows per page, sortable by severity, created (the default, newest first) and status.

- **Status is live.** People move and rename tickets in Jira, not here, so the status and title of the rows on screen are read from Jira when IdentityHub's copy is more than a minute old, or right away with Refresh.
- **Jira being down never empties the page.** The list is still shown with the last known statuses and a notice that they may be out of date.
- **Deleted in Jira** shows as "Deleted" instead of failing the list.
- **Sorting follows meaning, not the alphabet:** critical before high before medium before low; To Do before In Progress before Done.
- **Custom workflows still make sense.** Statuses are grouped by Jira's three status categories, so a project with statuses like "In Review" or "Blocked" sorts and displays sensibly: the name is shown as Jira has it, the category drives order and styling.
- **Every ticket links to Jira** the same way: the Jira icon and "View in Jira", in a new tab.

## Other decisions made for the user

- **Creating a ticket is an action on the tickets page, in a dialog,** not a second panel competing with the table for space. The page is the list the brief's mockup shows.
- **Secrets are caught twice.** The form warns while typing, and the server masks what it recognizes and says what it masked, so the user is never surprised by what reached Jira.
- **API keys are shown as identities to manage:** which projects each can reach, when it was last used, when it expires, and which ones nobody has used in 90 days.
- **The blog digest labels its own output:** the ticket says the summary is AI-written and unreviewed and links the post, so nobody mistakes it for a human's assessment.
- **The blog digest shows what it did:** its page says how often it checks, and the last check's result: the post it filed with a link to the ticket, "already has a ticket", or what went wrong and that the next check will try again.
- **The blog digest says what it needs:** it runs on two connectors, and until both work its page lists each one ("Anthropic writes the summaries: not connected") with a link to Connectors, and doesn't offer what would fail: the on switch is disabled and Check now isn't shown. Turning it off always works.
- **Every outside service is connected the same way,** on one Connectors page: the credential is checked with the service before it's saved, a rejected one is reported on its field, and a credential the service later rejects shows "needs reconnecting" with the form ready. Knowing one card means knowing them all.
