# IdentityHub: report NHI findings to Jira

A proof of concept for IdentityHub, a Non-Human Identity (NHI) management platform. A signed-in user connects their Jira Cloud site and files tickets for identity findings such as stale service accounts, overprivileged keys and expiring credentials. Scanners and pipelines can file the same tickets through a REST API.

The design and the reasoning behind it are in [docs/](docs/README.md), one file per review criterion: code architecture, frontend craft, security practices, product thinking, scope definition and architectural knowledge. This file covers how to run it, what it does, the assumptions made, and what is not done.

## Run it

Requirements: **Node.js 22.13 or newer**. Nothing else: no database server, no Docker, no native modules to compile.

```bash
npm install && npm run dev
```

Then open http://localhost:5173. npm 11 may warn that a few packages' install scripts were not run; nothing here needs them.

`npm run dev` creates a `.env` with a freshly generated encryption key on first run, creates the SQLite database under `data/`, and starts the backend (port 3001) and the frontend (port 5173).

### First use

1. **Register** with any email and a password of 10 or more characters. Each registration creates its own workspace (tenant).
2. Go to **Connectors** and **connect Jira**. You need:
   - your site address, for example `https://your-team.atlassian.net`
   - your Atlassian account email
   - an API token, created at https://id.atlassian.com/manage-profile/security/api-tokens

   A free Jira Cloud site from https://www.atlassian.com/software/jira/free is enough.
3. Go to **Tickets**, pick a project, and choose **Create ticket**.
4. For the blog digest (optional): connect **Anthropic** on the same page with an API key from https://console.anthropic.com/settings/keys, then turn it on in **Blog digest**.

To see tenant isolation, register a second user in a private browser window: it has its own connectors, findings and API keys, and can see nothing of the first.

## What it does

| Requirement | Where |
|---|---|
| Login, logout, secure sessions, concurrent users | Email and password; server-side sessions in an `HttpOnly`, `SameSite=Lax` cookie; every row scoped to a tenant |
| Jira integration after login | Connectors → Jira. The token is verified with Jira before it is saved, then stored encrypted |
| Create an NHI finding ticket | Tickets page: searchable project picker and a "Create ticket" dialog with title, description, plus optional identity, finding type, severity and owner (a search of the people who can be assigned in the project) |
| Recent tickets | A table of the tickets this app created in the selected project, 10 per page, newest first: severity, title, created time and the ticket's current Jira status. Sortable, with a Refresh action, and each row opens the Jira issue in a new tab |
| REST API | `POST /api/v1/findings` with an API key, and `GET /api/v1/findings/{id}` to check on a ticket later |
| Bonus: NHI Blog Digest | Blog digest page: each new blog post becomes a ticket with an AI summary written with the workspace's own Anthropic key, on a schedule or with Check now |

Three things go beyond the brief, because a scanner-to-Jira integration is not safe to use without them:

- **Repeat findings are deduplicated.** A scanner reports the same stale account on every run. If a ticket for the same identity, finding type and project is still open, IdentityHub adds a "seen again" comment (at most one a day) and returns the existing ticket instead of opening another. If that ticket was closed, a new one is opened that points to it.
- **Secrets are masked before they reach Jira.** A finding about an exposed credential often contains the credential. Known token formats (AWS, GitHub, Slack, Atlassian, Google, Stripe, JWTs, private keys, bearer tokens) are replaced with a label and the last four characters, and the response says what was masked. The form also warns while you type. This catches recognizable formats only; it is a safety net, not a guarantee.
- **API keys are least-privilege.** Each key is limited to the projects chosen when it was created, expires (90 days by default), is stored only as a hash, and shows when it was last used. IdentityHub's own keys are non-human identities, so they are treated the way the product would want.

## REST API

Create a key in **Settings → API keys**. It is shown once. Choose what it can do: create tickets, look them up, or both.

```bash
curl -X POST http://localhost:3001/api/v1/findings \
  -H "Authorization: Bearer $IDENTITYHUB_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: scan-2026-12-02-svc-deploy-prod" \
  -d '{
    "projectKey": "SEC",
    "title": "Stale Service Account: svc-deploy-prod",
    "description": "No activity for 180 days. Owner has left the company.",
    "identity": "svc-deploy-prod",
    "findingType": "stale",
    "severity": "high",
    "owner": { "email": "dana@example.com" }
  }'
```

| Field | Required | Notes |
|---|---|---|
| `projectKey` | yes | Jira project key. Must be one the API key is allowed to use |
| `title` | yes | 1–255 characters. Becomes the issue summary |
| `description` | yes | Up to 10,000 characters of plain text |
| `identity` | no | The identity the finding is about. Sending it turns on deduplication |
| `findingType` | no | `stale`, `overprivileged`, `expiring_credential`, `exposed_secret` or `other` (default) |
| `severity` | no | `critical`, `high`, `medium` (default) or `low`. Sets Jira's Priority (Highest, High, Medium, Low) where the project's create screen has that field, and is always added as a label |
| `owner` | no | Who should fix it: `{ "email": "..." }`, or `{ "accountId": "..." }` for a Jira account. The ticket is assigned to them if Jira knows them and lets them be assigned in the project; otherwise it stays unassigned and names the email. The response's `finding.owner` says which (`{ "name", "assigned" }`) |

The optional `Idempotency-Key` header makes a request safe to retry: the same key never creates a second ticket. A key replays only the request it was first sent with; reusing it for a different request gets 422.

| Status | Meaning |
|---|---|
| 201 | A Jira ticket was created. The `Location` header says where to look it up later |
| 200 | No new ticket: a repeat of an open finding (`"deduplicated": true`) or a replay of the same `Idempotency-Key` (`"replayed": true`) |
| 400 | Invalid JSON, or validation failed. `error.details` lists each field |
| 401 | API key missing, unknown, expired or revoked |
| 403 | The key is not allowed to use this project, or lacks the permission this call needs (`insufficient_scope`) |
| 409 | The workspace has no working Jira connection, or another request with this `Idempotency-Key` or identity is in progress or still being confirmed with Jira (`ticket_creation_unconfirmed`): retry shortly |
| 422 | Jira refused (unknown project, no permission, or the project requires fields IdentityHub does not set), or the `Idempotency-Key` was already used for a different request |
| 429 | Rate limit for this key (60 a minute). See `Retry-After` |
| 502 / 504 | Jira failed or timed out. If the code is `jira_create_unconfirmed`, the ticket may exist: retry with the same `Idempotency-Key` and you get it back instead of a duplicate. Otherwise nothing was created |

Success body:

```json
{
  "finding": {
    "id": "…", "projectKey": "SEC", "issueKey": "SEC-12",
    "issueUrl": "https://your-team.atlassian.net/browse/SEC-12",
    "title": "Stale Service Account: svc-deploy-prod",
    "identity": "svc-deploy-prod", "findingType": "stale", "severity": "high",
    "status": { "name": "To Do", "category": "todo" },
    "occurrenceCount": 1, "lastSeenAt": "…", "source": "api", "createdAt": "…"
  },
  "deduplicated": false,
  "replayed": false,
  "commentAdded": false,
  "redactions": []
}
```

To check on a ticket later, call the `Location` from the 201 with a key that can look up tickets:

```bash
curl http://localhost:3001/api/v1/findings/<id> -H "Authorization: Bearer $IDENTITYHUB_API_KEY"
```

It returns `{ "finding": { …, "status": { "name": "In Progress", … } }, "statusStale": false }`, with the status read from Jira. If Jira can't be reached, the last known status comes back with `"statusStale": true`. A ticket from another workspace, or outside the key's projects, is a 404.

Every error has the same shape, with a message written for a person:

```json
{ "error": { "code": "project_not_allowed", "message": "This API key is not allowed to create findings in project OPS." } }
```

## Bonus: NHI Blog Digest

An automation each workspace can turn on on the **Blog digest** page: pick the Jira project, and every new post on the Oasis Security blog becomes a ticket with the post's title and a summary written by Claude. The server checks every 6 hours (`DIGEST_INTERVAL_HOURS`, whole hours, 0 turns the schedule off), and **Check now** runs it on demand. When a workspace was last checked is kept in the database, so restarting the server doesn't reset the wait.

It runs on two of the workspace's **connectors**: Anthropic writes the summary and Jira takes the ticket. Anthropic is connected like Jira, with the workspace's own API key, checked with Anthropic before it's saved and stored encrypted. The server has no model key of its own, so each workspace's usage is billed to its own Anthropic account. Until both are connected, the Blog digest page says which one is missing and doesn't offer Check now.

How it behaves:

- **Every new post is filed, once per workspace.** A check files each post published since the last one it filed, oldest first. Turning the digest on starts from the newest post rather than the blog's back catalogue. The post URL is the idempotency key, so a check after a post was filed does nothing, and a retry can't create a second ticket. The public API refuses idempotency keys that start with `digest:`, so nobody else can claim a post's key.
- **A post is summarized once.** The summary of a public post holds nothing of any workspace, so it is cached and reused: ten workspaces cost one model call, made with the key of the first workspace that needed it. A workspace still needs its own working Anthropic connection for the digest to run.
- **A revoked key is noticed.** If Anthropic rejects a workspace's key, its connection is marked as needing reconnecting, like a rejected Jira token.
- **It goes through the same create path as every ticket.** Secret masking, saving before Jira, and the tickets list all apply. The ticket's source is `digest`.
- **The ticket says an AI wrote it.** The server adds a header with the source link and "written by an AI model and not reviewed by a person". The header is set by the server, not taken from the summary, so it is always there.
- **The post is untrusted input to the model.** It is fenced in the prompt and can't close the fence, the model has no tools, and the summary length is capped. The blog is fetched with a timeout and a size cap, and redirects are followed only on the same host.
- **A passing Jira failure is retried, and a check always ends.** A timeout before the create was sent, a 5xx or a 429 is retried with backoff, never sooner than Jira's `Retry-After`. A scheduled check waits up to a minute; Check now waits at most a few seconds, then answers. The model call has a 60-second timeout. Anything else waits for the next check (a failed one is retried after an hour), and the Blog digest page and the server log show what went wrong.
- **One workspace can't hold up the others.** Scheduled checks run one workspace at a time, and an error in one is logged and the next one runs.

The blog has no RSS feed, so the digest reads the blog index, opens the first 6 posts, and orders them by published date (a pinned post can sit above newer ones). More than 6 new posts between two checks would file only the newest 6.

## Tests

```bash
npm test
```

No network and no Jira account are needed. The suite is deliberately small: one test per requirement or security property, and none that depend on real time, so it gives the same result on any machine. Tests live outside the source, in a folder named for their kind:

- `backend/test/integration` runs the real application in process, on a real in-memory database, with Jira, the blog and Anthropic all faked at the network: sessions, tenant isolation, connectors, the public API, deduplication, secret masking, a lost answer from Jira, the tickets list and the blog digest.
- `frontend/test/component` covers the states a user sees on the tickets page, in the table, on the Connectors page and on the Blog digest page.
- `backend/test/unit` covers the secret masker, reading the blog (ordering posts by date, fencing a post in the prompt), the summarizer's handling of the model's answer, the database's guard against a second ticket for the same key or problem, and the startup check of `DIGEST_INTERVAL_HOURS`.

What each test proves, and what is deliberately not tested, is in [docs/architecture.md](docs/architecture.md#tests).

## Project layout

```
frontend/   React app (Vite, React Query, React Hook Form, shadcn/ui-style components)
backend/    Fastify API
  src/server.ts      loads .env, opens the database file, starts listening
  src/routes/        HTTP only: parse, validate, call a service, shape the response
                     one folder per resource; web-routes.ts (session) and public-routes.ts (API key)
  src/services/      all the logic; build-services.ts wires everything, findings/ and digest/ group a service with its helpers
  src/repositories/  all SQL; tenant/ is bound to one workspace, system/ holds the pre-login lookups
  src/domain/        the model, types only: one file per record, and the TicketTracker interface
  src/integrations/  everything outside: jira/, anthropic/, blog/, connectors/
  src/security/      who is acting (TenantContext), password hashing, encryption and tokens, secret masking
  src/errors/        AppError, the error a client sees, its messages, and two internal ones services catch
  src/infrastructure/ the SQLite database and its schema, clock
  test/              integration/ and unit/ tests; helpers/ has the harness and the fakes for Jira, the blog and Anthropic
contract/   the API contract: request schemas (zod), response types and the secret formats masked,
            used by frontend and backend so they cannot disagree
docs/
  README.md  index of the design docs, one file per review criterion
scripts/    bootstrap.mjs: creates .env with a fresh encryption key on the first npm run dev
```

## Assumptions and decisions

The full reasoning is in [docs/design.md](docs/design.md) and [docs/scope.md](docs/scope.md). The ones a reviewer is most likely to ask about:

- **Jira Cloud with an API token, not OAuth.** The brief asks for the most frictionless way to run the project, and OAuth would require every reviewer to register an Atlassian developer app first. The token is verified before saving, encrypted at rest with AES-256-GCM, never returned by any endpoint and never logged. OAuth 2.0 (3LO) is the production path; the Jira client is isolated so the change is local. Because a classic API token carries all of the user's Jira permissions, a dedicated low-privilege Jira account is recommended.
- **Only `https://<name>.atlassian.net` is accepted as a site address.** The server calls whatever address a user types, so anything else would be a server-side request forgery risk. Redirects are never followed.
- **A workspace per registration.** Every table carries a tenant id, and tenant data is reached only through repositories bound to one workspace, so tenant isolation is structural. Invitations and roles are not built; the schema allows several users per tenant.
- **A ticket's row is saved before Jira is called, and confirmed after.** Creating a ticket writes to Jira and to the database, and either can fail in between. Saving the intent first means a lost answer from Jira or a crash can't leave a ticket IdentityHub doesn't know about, or let a retry create a second one. An unconfirmed attempt is settled by searching Jira for a reference label the issue carries. See [docs/design.md](docs/design.md#creating-a-ticket-the-intent-is-saved-first).
- **Which tickets to list comes from IdentityHub's own database; their status and title come from Jira.** The database is exactly "tickets created from this app", is isolated per tenant, and shows a new ticket immediately (Jira's search index lags). Status and title are read from Jira for the rows on screen and cached. If Jira is unreachable the table stays, marked as possibly out of date.
- **Severity sets Jira's Priority only where the project allows it.** Priority names, and whether the field can be set on create, differ per Jira project, so the app reads the create screen and sets Highest, High, Medium or Low only if that field and name exist. The severity is always added as a label too.
- **The owner never blocks a ticket.** The owner is looked up among the people who can be assigned in the project and assigned right after the create. If Jira doesn't know them, the ticket is still created, unassigned, with the owner's email written in it.
- **Issue type.** `Task` if the project has it, otherwise the project's first non-subtask type. Projects that require extra custom fields are not supported, and the error names the missing fields.
- **No native dependencies.** SQLite is Node's built-in `node:sqlite` and passwords are hashed with scrypt from Node's standard library, so `npm install` never compiles anything.
- **The blog digest's source** is assumed to be the Oasis Security blog (`BLOG_URL` changes it).
- **Each workspace brings its own Anthropic key**, connected like Jira, instead of one key in the server's configuration. Credentials are handled one way for every outside service, and each workspace's usage is its own.

## Not done

- OAuth 2.0 for Jira; Jira Data Center
- Invitations, roles, more than one user per workspace
- Password reset, email verification, MFA
- Project-specific required fields
- An audit log; rotation of the encryption key
- Closing a ticket automatically when a scanner stops reporting it
- Detecting secrets that have no recognizable format
- A production build and deployment setup: the project runs in development mode only
- Deduplication, rate limiting and the digest schedule assume a single API process (they use in-process state, with database constraints as the backstop)
- Digest: a review step before a summary is filed; a history of checks beyond the last one; refreshing a cached summary when a post is edited
