# Scope

What the proof of concept does, which Jira projects and fields it supports, the assumptions it makes, and what it deliberately leaves out.

## Goals

- A logged-in user connects their Jira Cloud site, picks a project, and files an "NHI finding" ticket.
- They see the most recent tickets this app created in that project, with their current Jira status.
- External systems create the same tickets through a REST endpoint with an API key.
- The integration is safe to point a noisy scanner at: repeat reports don't create duplicate tickets, leaked secrets are masked before they reach Jira, and API keys carry only the access they need.
- Bonus: an automation each workspace can turn on, filing every new blog post as a ticket with an AI summary.
- The reviewer can run everything with one command and no external services except Jira.

## Jira: what is supported

| Area | Supported | Why |
|---|---|---|
| Jira edition | Jira Cloud, at `https://<name>.atlassian.net` | The free Jira the brief points to is Cloud. Accepting only Atlassian's own hosts is also what keeps the server from being pointed at internal addresses |
| Authentication | An API token (site, account email, token) | Runnable without registering an Atlassian app. The trade-off against OAuth is in [design.md](design.md) |
| Connections | One Jira site and one Anthropic key per workspace, on the Connectors page, each with its own credential | What a team needs; several sites would need a site picker everywhere. Anthropic is the workspace's own, so usage is billed to it |
| Projects | Any project the connected account can create issues in. The picker searches them by name or key, and a key can also be typed | The project list belongs to the customer's Jira, not to us |
| Issue type | `Task` if the project has it, otherwise its first non-subtask type | Every project has different types; this works in all standard templates |

## Fields

| Field | Sent to Jira as | Notes |
|---|---|---|
| Title | Summary | Required, 1–255 characters |
| Description | Description, converted from plain text to Jira's document format | Required, up to 10,000 characters |
| Identity | A header line in the description | Optional. Turns on deduplication |
| Finding type | A header line and a label (`nhi-stale`, ...) | Optional: `stale`, `overprivileged`, `expiring_credential`, `exposed_secret`, `other` (default) |
| Severity | Priority, a header line and a label (`severity-high`, ...) | Optional: `critical`, `high`, `medium` (default), `low`, mapped to Highest, High, Medium, Low. Priority is set only where the project's create screen has the field and that name; the label is always there |
| Owner | Assignee (and an "Owner" header line when given as an email) | Optional: an email, or a Jira account picked in the app. Looked up among the people who can be assigned in the project, assigned right after the create. An owner Jira doesn't know leaves the ticket unassigned, never uncreated |
| Origin | The label `identityhub-nhi` and a "Reported by" line | So the Jira side can tell where a ticket came from |

Not supported: projects that require extra custom fields on create. The error names the missing fields instead of failing silently.

## Tenancy

A workspace per registration, one user each. Every row is scoped to a workspace. The schema already allows several users per workspace, so adding invitations later needs no migration.

## Assumptions

- The blog digest's source is the Oasis Security blog. The address is a setting (`BLOG_URL`). Its tickets are filed automatically, without a person reviewing the summary first; the ticket says so.
- Node.js 22.13 or newer is installed. Nothing else is needed: no database server, no Docker, no native modules.
- The app runs as one process. That is enough for a proof of concept and is what the rate limiter and the digest schedule assume.

## Not done (on purpose)

- OAuth 2.0 for Jira; Jira Data Center
- Invitations, roles, several users per workspace
- Password reset, email verification, MFA
- Project-specific required fields, Jira priority, assignee
- An audit log; rotation of the encryption key
- Closing a ticket automatically when a scanner stops reporting the finding
- Detecting secrets that have no recognizable format
- Reviewing a digest summary before it is filed (a draft the app shows first); a schedule per workspace; a history of digest checks beyond the last one; refreshing a cached summary when a post is edited
- A production build and deployment setup
- Running several API instances: the rate limiter and the digest schedule keep their state in the process
