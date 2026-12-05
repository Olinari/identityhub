# Architecture

How the code is laid out, which layer does what, and the rules that keep the layers apart.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + TypeScript | Standard, fast to run |
| Server state | TanStack Query (React Query) | Loading, error, cache and refetch handled in one place |
| Forms | React Hook Form + zod | Same validation schema as the backend |
| UI components | shadcn/ui (Radix + Tailwind), lucide-react icons | Accessible controls without hand-building them; source lives in the repo |
| Backend | Node 22 + Fastify + TypeScript | Small, scoped plugins, structured logging built in |
| Database | SQLite through Node's built-in `node:sqlite`, plain SQL | No database server to install and no native module to compile |
| API contract | `contract/` zod schemas, types, secret patterns | One definition of the API, used by both sides |

Run: `npm install && npm run dev`. A bootstrap step creates `.env` with a random encryption key if it is missing, and the backend applies its migrations at startup.

## Layout

```
frontend/                 React app (talks only to /api)
  src/features/{auth,connectors,jira,findings,digest,api-keys}
  src/components/ui       shadcn/ui-style components (Button, Input, Dialog, Table, ...)
  src/lib/api.ts          one fetch wrapper: errors, 401 handling
backend/
  src/server.ts           starts the process: loads .env, opens the database file, listens
  (services/build-services.ts is the composition root, no HTTP: repositories, then connectors and
   connections, then the ticket tracker, then the services, each built by its own folder's builder)
  src/app.ts              the HTTP app: plugins, headers, the two ways in, each behind its hook; starts the scheduled tasks
  src/scheduled-tasks.ts  the scheduled tasks (the blog digest today)
  src/scheduler.ts        runs a scheduled task on a timer for as long as the app runs
  src/routes/             HTTP only: parse, validate, call a service, shape the response
    <resource>/           a folder per resource (auth, connectors, jira, findings, api-keys, digest).
                          web-routes.ts is for the web app (session cookie), public-routes.ts for
                          the public API (API key, scopes). Handlers are inline in those files;
                          a handler two routes share lives in the resource's handlers/ folder
                          (only findings/handlers/create-finding.ts today)
    index.ts              which routes are in each group: signed-in web app, public API
    auth/session-cookie.ts  everything about the session cookie: name, attributes, set, clear, read
    helpers.ts            tenant, user, idempotency key, rate limits
    error-handler.ts      every error in one shape, with a message for a person
  src/services/           all the logic
    findings/             FindingService and its rules: fingerprint, masking, ticket content, public shape
    digest/               DigestService, and how a post becomes a finding
    auth-service.ts, api-key-service.ts, connection-service.ts
  src/repositories/       all SQL
    tenant/               bound to one workspace when built; no method takes a tenant id
    system/               lookups before a workspace is known (login, session, API key) or across workspaces
  src/domain/             the model, types only: one file per record (finding, connection, API key,
                          digest settings, user, session) and the TicketTracker interface. Imports
                          nothing but the contract
  src/integrations/       everything that talks to the outside world
    jira/                 JiraTicketTracker (the Jira adapter), JiraClient, Jira error mapping
    anthropic/            a client per workspace key: check the key, send one prompt, sort its errors
    blog/                 the blog reader
    connectors/           one Connector per outside service (Jira, Anthropic): how its credential is checked and used
  src/security/           who is acting and what they may touch (TenantContext), password hashing,
                          encryption and tokens, secret masking
  src/errors/             AppError, the error a client sees (a kind, not an HTTP status), the messages
                          built from it, and two internal errors services catch: TicketCreateUnconfirmed
                          (a create sent but not answered) and SummaryError (an unusable summary)
  src/infrastructure/     db/ (opening the database, the schema), clock
  test/                   integration/ tests and helpers/ (harness, fake Jira, fake blog, fake Anthropic)
contract/                 the API contract: zod schemas, response types and the secret patterns
docs/
```

The top level names the layers the brief asks to see separated: `frontend` and `backend`, plus `contract` for the agreement between them. Each is an npm workspace with its own `package.json`, so its dependencies stay its own; `contract` is imported as `@identityhub/contract` by `frontend` and `backend`.

`contract` is neither frontend nor backend code. It holds no behaviour, only what the two sides must agree on: the shape and validation rules of every request, the shape of every response, and which secret formats the API masks. That lets the form and the server validate with the same code, and the typing-time warning and the server's masking use the same patterns. Only what both sides use belongs here: anything one side alone needs lives with that side. So the masking itself is in the backend, the warning's detection is in the frontend, and the query-string schemas the backend parses sit next to the routes that read them. It is consumed as TypeScript source, with no build step. If the frontend and backend ever split into separate repositories or teams, the same zod schemas can generate an OpenAPI spec, and that spec becomes the contract instead.

File and folder names are kebab-case throughout (`create-ticket-dialog.tsx`, `finding-service.ts`); the components and classes inside keep their PascalCase names.

The frontend's internal structure is in [frontend.md](frontend.md).

## Rules between the backend layers

- Routes never touch the database or Jira directly.
- Errors are domain errors: an `AppError` has a kind (`not_found`, `conflict`, `rejected`, `upstream_failed`, …), a code and a message for a person, but no HTTP status. `routes/error-handler.ts` turns a kind into a status in one table, so `domain/` knows nothing about HTTP.
- Both entry points (browser session and API key) resolve to the same `TenantContext { tenantId, actor }` and call the same `FindingService.create()`, through one shared handler (`routes/findings/handlers/create-finding.ts`). The UI and the public API cannot drift apart; their route files differ only in what each caller needs, such as the public API's scopes and `Location` header.
- Tenant data is reached only through repositories bound to one workspace (`repositories/tenant/`): a service asks for `findings(tenantId)` and gets a repository whose every query is filtered by that workspace, with no method taking a tenant id. Code above the repositories can't forget the workspace or pass the wrong one. The few queries that run before a workspace is known (login, session, API key lookup) or across workspaces (which are due for the digest, the shared summary cache) live apart in `repositories/system/`, so anything that crosses workspaces is visible in review. Services stay shared, since they hold caches, and get a factory per repository from `repositories/build-repositories.ts`.
- `FindingService` talks to a `TicketTracker` (`domain/ticket-tracker.ts`): create a ticket, read its status, find it by our reference, add a comment, check a project accepts tickets, and search projects and assignable people for the pickers (through `ProjectService`, so no route touches Jira). It contains no Jira words. `JiraTicketTracker` is the Jira adapter: it chooses and caches the issue type and the priorities the create screen accepts, maps severity to Priority, looks up the owner and assigns them after the create, builds Jira's document format, maps tags to labels, and treats a 404 as deleted. A create that was sent but not answered comes back as `TicketCreateUnconfirmed`, so the service can tell "refused, nothing exists" from "maybe created" without knowing Jira's errors. A second tracker would be one more adapter and one more connector.
- `JiraClient` is the only code that talks to Jira. It knows Jira's REST API and nothing about findings or tenants. `jira-error-messages.ts` turns Jira's refusals into the messages users read; connecting has its own wording, in the Jira connector, because that form needs to say which field is wrong.
- `AnthropicApi` (`src/integrations/anthropic/`) is the only code that calls Anthropic, and the only code that imports its SDK.
- Credentials for outside services are only touched by `ConnectionService`, which hands out ready clients (below).
- In dev, Vite proxies `/api` to the backend, so the browser sees one origin. No CORS configuration is needed.

## Data model

| Table | Key columns |
|---|---|
| `tenants` | id, name (unique, ignoring case), created_at |
| `users` | id, tenant_id, email (unique), password_hash, created_at |
| `sessions` | id_hash, user_id, tenant_id, created_at, expires_at, last_seen_at |
| `connections` | tenant_id + provider (`jira`/`anthropic`, unique together), settings (the service's non-secret details, JSON), secret_enc, status (`active`/`invalid`), verified_at, created_by |
| `api_keys` | id, tenant_id, name, prefix, key_hash, scopes, allowed_projects, expires_at, created_by, last_used_at, revoked_at |
| `findings` | id, tenant_id, project_key, state (`creating`/`created`/`unknown`), state_changed_at, issue_key, issue_url (set once Jira confirms), title, identity, finding_type, fingerprint, active, occurrence_count, last_seen_at, last_commented_at, previous_issue_key, owner_name, owner_assigned, severity, jira_status_name, jira_status_category, status_checked_at, source (`ui`/`api`/`digest`), created_by_user_id, created_by_api_key_id, idempotency_key, request_hash, created_at |
| `digest_settings` | tenant_id (unique), enabled, project_key, updated_by, updated_at, and the last check: when, outcome, post, issue, error |
| `digest_summaries` | post_url + model + prompt_version (unique), summary, created_at. No tenant_id: summaries of public posts, shared by every workspace |

`findings` has a unique index on `(tenant_id, idempotency_key)` and a partial unique index on `(tenant_id, fingerprint)` where `active` is set.

Why a finding has a `state`, and why there is no ORM, is in [design.md](design.md).

## Jira calls

| Purpose | Jira endpoint |
|---|---|
| Verify connection | `GET /rest/api/3/myself` |
| Project picker | `GET /rest/api/3/project/search?query=` |
| Issue types for a project | `GET /rest/api/3/issue/createmeta/{project}/issuetypes` |
| Create issue | `POST /rest/api/3/issue` |
| Find an issue by its reference label (settling a lost answer) | `GET /rest/api/3/search/jql` |
| Status and title of an existing issue | `GET /rest/api/3/issue/{key}?fields=status,summary` |
| "Seen again" comment on a repeat finding | `POST /rest/api/3/issue/{key}/comment` |

## Internal API (browser, session cookie)

```
POST   /api/auth/register | /login | /logout
GET    /api/auth/me
GET    /api/connectors             every service's connection, never a credential
PUT    /api/connectors/:provider   connect (checked with the service first)    DELETE (disconnect)
GET    /api/jira/projects?query=
GET    /api/digest                 PUT (settings)   POST /api/digest/run (Check now)
GET    /api/findings?projectKey=&page=&sort=&order=&refresh=
POST   /api/findings
GET    /api/api-keys               POST             DELETE /api/api-keys/:id
```

## Public REST API (API key)

`POST /api/v1/findings`

```
Authorization: Bearer ihk_<prefix>_<secret>
Idempotency-Key: <optional, up to 255 chars>

{
  "projectKey": "SEC",
  "title": "Stale Service Account: svc-deploy-prod",
  "description": "...",
  "identity": "svc-deploy-prod",
  "findingType": "stale",
  "severity": "high",
  "owner": { "email": "dana@example.com" }
}
```

`identity`, `findingType`, `severity` and `owner` are optional. Sending `identity` turns on deduplication. `owner` is `{ "email" }` or `{ "accountId" }`.

| Status | When |
|---|---|
| 201 | Created, with a `Location` header for looking it up later. Body: `finding` (id, issueKey, issueUrl, projectKey, title, identity, findingType, severity, status, occurrenceCount, lastSeenAt, source, owner, createdAt), `deduplicated`, `replayed`, `commentAdded`, `redactions` |
| 200 | Same body, no new ticket: a repeat of an open finding (`"deduplicated": true`) or the same `Idempotency-Key` seen before (`"replayed": true`) |
| 400 | Malformed JSON or failed validation, with per-field details |
| 401 | Missing, unknown, expired or revoked key |
| 403 | Key is not allowed to use this project (`project_not_allowed`), or lacks the scope the call needs (`insufficient_scope`). Checked before Jira is called |
| 409 | Tenant has no working Jira connection (`jira_not_connected`, `jira_credentials_invalid`), or an earlier attempt with this key or identity is still unconfirmed (`ticket_creation_unconfirmed`, retry shortly) |
| 422 | Valid shape, but Jira rejects it (unknown project, no permission, required fields), or the `Idempotency-Key` was already used for a different request (`idempotency_key_reused`) |
| 429 | Rate limit for this key, with `Retry-After`. Requests with a key that doesn't exist are limited by address |
| 502 / 504 | Jira failed, rate limited us, or timed out. `jira_create_unconfirmed` means the create was sent and the answer lost: retry with the same `Idempotency-Key` and IdentityHub returns the ticket if Jira made it. Any other code means nothing was created |

`GET /api/v1/findings/{id}` returns one finding with its current Jira status: `{ finding, statusStale, statusStaleReason }`. It needs a key with the `findings:read` scope; creating needs `findings:create`. Each public route declares the scope it needs, and the API-key hook checks it. The status is re-read from Jira when IdentityHub's copy is more than a minute old; if Jira can't be reached, the last known status comes back marked stale. A finding in another workspace, outside the key's projects, or not yet confirmed by Jira is a 404.

Error body, same shape everywhere:

```
{ "error": { "code": "validation_failed", "message": "...", "details": [{ "field": "title", "message": "..." }] } }
```

How API keys are issued and stored is in [security.md](security.md).

## Connectors

A workspace connects outside services with its own credentials: Jira, where tickets go, and Anthropic, which writes the blog digest's summaries. Both are one model:

```
backend/src/integrations/connectors/
  connector.ts            the Connector interface, and the types each service plugs in
  jira-connector.ts       email + API token, checked with GET /rest/api/3/myself
  anthropic-connector.ts  API key, checked by listing the models (no tokens used)
backend/src/services/connection-service.ts      store, check, describe and use any connection
backend/src/repositories/tenant/connection-repository.ts
backend/src/routes/connectors/web-routes.ts    GET /api/connectors, PUT/DELETE /api/connectors/:provider
```

- **What a connector says about its service:** the input schema (from `contract/`, the same rules the form checks), how to check a credential with the service before anything is stored, how to build a client from a stored one, which error means "the service no longer accepts this credential", and how errors are worded for users.
- **What `ConnectionService` does for every service:** encrypts the credential (AES-256-GCM), stores it with the non-secret details (Jira's site and account, Anthropic's last four characters), describes the connection without the secret, and runs code with a ready client: `withClient(tenantId, 'jira', client => …)`. If the service rejects the stored credential, the connection is marked `invalid`, so the UI asks to reconnect and later calls fail fast. The mark applies only if the row still holds the credential that failed, so a reconnect that lands mid-call isn't undone.
- **One table:** `connections`, keyed by workspace and provider. The non-secret details are JSON, parsed by the service's own schema on every read.
- **Adding a service** is a provider name in `contract/`, its types in `ConnectorTypes`, one Connector, and a card on the Connectors page. Nothing in `ConnectionService`, the table or the routes changes.

## Blog digest

An automation inside the backend: each workspace turns it on on the Blog digest page and picks a project, and the server files every new post on the blog as a ticket with an AI summary. It runs on two of the workspace's connectors: Anthropic writes the summary with the workspace's own key, and Jira takes the ticket.

```
backend/src/integrations/blog/blog-source.ts      find the recent posts, newest first, and extract their text (BlogSource, built from config)
backend/src/services/digest/summarize-post.ts           the prompt (fenced post, version) and what counts as a usable summary
backend/src/integrations/anthropic/create-completion.ts  the model call: one prompt in, the text and how it ended out
backend/src/services/digest/post-to-finding.ts           how a post and its summary become a finding
backend/src/integrations/anthropic/anthropic-api.ts      a client for one workspace's key: check the key, complete a prompt
backend/src/services/digest/digest-service.ts      settings, a check, the scheduled run for every workspace that is due
backend/src/repositories/tenant/digest-settings-repository.ts, system/digest-schedule-repository.ts, system/digest-summary-repository.ts
backend/src/routes/digest/web-routes.ts     GET/PUT /api/digest, POST /api/digest/run
```

- **A check, for one workspace:** fetch the blog's recent posts (cached for 10 minutes; a failed fetch for 1 minute, so an outage costs one fetch, not one per workspace). Work out which are new for this workspace, then for each, oldest first: get its summary and create the ticket through `FindingService.create`. It acts as the workspace's `digest` actor, with source `digest`, severity low and the label `identityhub-blog-digest`.
- **Which posts are new:** every recent post newer than the newest one this workspace has filed (or published at the same moment, which the real blog does). A workspace that has filed none of them, because it was just turned on or was off for a long time, starts from the newest post instead of filing the blog's back catalogue. A check looks at the 6 newest posts, so a gap of more than 6 posts between checks files only the newest 6.
- **Once per post:** the idempotency key is `digest:<post url>`, so a post becomes one ticket per workspace however often it runs. If a later check's summary is worded differently (a new model or prompt version), the create answers `422 idempotency_key_reused`, which the digest reads as "already filed". Keys share one namespace per workspace, so the public API refuses an `Idempotency-Key` that starts with `digest:`; otherwise an API key could claim a post's slot and the digest would think it was filed.
- **Anthropic is required:** turning the digest on needs a working Anthropic connection, and so does every check, even when the summary is already written. A workspace that disconnects Anthropic gets a failed check saying so, not tickets from someone else's key.
- **Once per summary:** `digest_summaries` caches the summary by post URL, model and prompt version, and every workspace reuses it. Writing one uses the key of the workspace that needed it first. A call in flight is shared only within one workspace, so one workspace never gets another's failure (a rejected key, a rate limit). It is the one table without a tenant id, on purpose: its only input is a public page, and nothing from any workspace goes into the prompt.
- **Provenance:** the source link, publish date and "written by an AI model (name) and not reviewed by a person" are header lines added by the server (`extraFacts`), not part of the summary. The name is the model that actually answered, which can be a fallback, and is stored with the cached summary.
- **Schedule:** it's declared as a scheduled task in `scheduled-tasks.ts` (`app.ts` starts it with `scheduler.ts`, started and stopped with the app), and it ticks once a minute and asks which workspaces are due: on, and last checked more than `DIGEST_INTERVAL_HOURS` ago (6 by default), or whose last check failed more than an hour ago. "Due" comes from the last check saved in the database, not from when the process started, so a restart (or `tsx watch` reloading on every save) neither resets the wait nor runs anything twice, and a server that was down catches up within a minute. Workspaces run one at a time, never-checked first; each one's failure is caught and logged, so one broken workspace can't stop the rest. Ticks never overlap. `DIGEST_INTERVAL_HOURS` is checked at startup (whole hours, 0 to 168): a bad value would otherwise reach `setInterval` as `NaN` or an overflow, which Node runs every millisecond.
- **Check now** is `POST /api/digest/run`: no body, behind the session and Origin check, 5 a minute per session, and a second click while a check runs waits for that check.
- **Retries:** Jira failures that may pass (a timeout or unreachable Jira before the create was sent, a 5xx, a 429) are retried with backoff, never sooner than Jira's `Retry-After`. How long a check may wait depends on who is waiting: a scheduled check retries twice (1 s, 4 s) and waits up to a minute; Check now retries once and waits up to 5 seconds, then answers. A create whose answer was lost is not resent blind; it is settled through its reference label, like any other ticket. Waiting goes through the injected clock. Anything else is recorded on the Blog digest page and the server log, and the next check is the retry.
- **Bounded:** the blog fetch has a 20-second timeout per request and a 2 MB cap per page, and a page that stops partway is a blog error, not a crash. The model call has a 60-second timeout and one retry (the SDK's default is 10 minutes, three tries). Only a finished answer (`end_turn`) is used.
- **Errors and logs:** what a workspace sees is a fixed message per cause (key rejected, no credit left, rate limited, unreachable, provider error with its HTTP status); the provider's own error text, which can include billing state and request ids, goes to the server log only. A rejected key marks the workspace's Anthropic connection invalid, like a rejected Jira token. An account with no credit is told so and the connection stays active, since the key works: checking a key when connecting lists models, which succeeds without credit, so this shows up on the first summary. Anthropic reports it as a 402, or as a plain 400 whose message mentions the credit balance; that message is matched, and if its wording changes the error falls back to the generic one. Every failed check is logged as a warning, an unexpected one as an error.
- **Without Anthropic connected** turning it on is refused with `409 anthropic_not_connected`, and the page says which connector is missing, with a link to Connectors. The server has no model key of its own.
- **Reading the blog:** it has no RSS feed. The digest reads the index page, opens the first 6 posts and orders them by the published date in each page's structured data (a single object, a list or a `@graph`), because a pinned post can sit above newer ones. Posts without a date are left out, since they can't be placed in time; only if none has a date is the index order used.

## Tests

Few tests, each proving one requirement or security property, at the layer where it happens. Nothing is tested twice. Runner: Vitest. `npm test` runs everything with no network access and no Jira account.

Each workspace keeps its tests outside its source, in a folder named for the kind of test:

```
backend/test/integration/    the real app, a real database, a fake Jira
backend/test/helpers/        the test harness, the fake Jira, the fake blog and the fake Anthropic
frontend/test/component/     what the user sees in each state
frontend/test/helpers/       jsdom setup and the faked API
backend/test/unit/           the secret masker, the blog reader, the summarizer and the config
```

**No flakiness by construction.** No test waits on a real timer or the real clock:

- Time-dependent rules (key expiry, the comment throttle, the settle window for unconfirmed creates, the age of a cached status, the digest's backoff and when a workspace is due) read an injected clock, so tests can move time forward. The tests do this for key expiry, status age, the digest's backoff and its schedule, where waiting just moves the clock.
- The digest's scheduler is the one real timer. Its tests fake only `setInterval` and step it one tick at a time.
- The fake Jira never delays. "Jira's answer was lost" is simulated as Jira creating the issue and a gateway answering 504, so it behaves the same on any machine.
- Frontend tests use fixed dates with `Date` frozen, and wait on what the user would see, never on sleeps.
- Every suite passes repeatedly in shuffled order.

**How a backend integration test runs**

- The real Fastify app, started in-process and called with `app.inject()`. No port, no browser.
- A real SQLite database, created fresh in memory for each test file, with the real migrations.
- Everything outside is faked at the network, the same way for all three services: an undici `MockAgent` installed as the global dispatcher answers for Jira (`https://test.atlassian.net`), the blog (`https://blog.example`) and Anthropic (`https://api.anthropic.com`), and refuses any other host. The real `JiraClient`, blog reader, Anthropic SDK and their error mapping all run. The fake Jira records the exact requests; the fake blog serves real HTML; the fake Anthropic accepts only known keys, so a key can be "revoked", runs out of credit on demand, and records which key wrote each summary.
- The app takes no test-only dependencies: `buildApp({ config, db, clock? })` is the production call. Only its configuration (an in-memory database, a cheaper password hash, no digest schedule unless a test turns it on) and its clock differ.
- Nothing inside the app is mocked. Only the outside world is.

**Backend integration tests**

| File | Proves |
|---|---|
| `auth` | The session cookie is `HttpOnly` and `SameSite=Lax`, only its hash is stored, and it is dead after logout. Login works with the right password, and a wrong password and an unknown email get the same answer. A write from another origin is refused even with a valid cookie. Registration needs a workspace name; an email with an account, or a workspace name in use (ignoring case), is refused per field, and two sign-ups with the same email at once make one account |
| `tenant-isolation` | Tenant B cannot see or touch tenant A's tickets, API keys or Jira connection. An API key acts only as its own tenant |
| `connectors` | Every service is listed, none connected at first. A Jira token or Anthropic key is saved only after the service accepts it, stored encrypted and never returned; Anthropic shows only the key's last four characters. Internal addresses and lookalike Jira hosts are refused before any request is made. One service's body is refused by another, and an unknown service is a 400. Disconnecting removes the credential, and one workspace's connections are invisible to another |
| `findings` | The issue Jira receives has the right fields. Invalid input is refused per field. An unknown project gets a message that names it |
| `create-intent` | A refused create leaves nothing behind. A lost answer (a gateway's 504, or a 201 whose body can't be read) is reported as unconfirmed, and a retry finds the ticket in Jira instead of creating another |
| `public-api` | A key is shown once, stored only as a hash, and works. Missing, unknown, revoked and expired keys are refused before Jira is called. A key outside its projects gets 403. The same `Idempotency-Key` creates one ticket; reusing it for a different request, or from a key limited to other projects, gets 422 and reveals nothing. Each key is rate limited however its header is spelled, and made-up keys by address. A key with read access finds the ticket at its `Location`, with the current Jira status; a create-only key gets 403, and another workspace's ticket is a 404 |
| `deduplication` | A repeat while open adds a comment and returns the existing ticket. A repeat after closing opens a new ticket that points to the old one. Simultaneous reports create one ticket |
| `secret-masking` | Secrets in a finding reach neither Jira nor the database, and the response says what was masked where |
| `ticket-list` | Pages of 10, newest first, with the total. Status and title follow Jira, and when Jira is down the list is still returned with the last known values, marked stale |
| `digest` | Off until turned on with a project. A check files the newest post once, with the source link and the AI note in the header; a second check files nothing and makes no model call. Posts published since the last one filed are all filed, oldest first, but turning it on doesn't file the back catalogue. A post's summary is written once, with the first workspace's key, and a double click checks once. It can't be turned on without Anthropic connected. A revoked key marks the connection invalid and reconnecting fixes it; a key with no credit left says so and stays connected. Two workspaces checking at once never share a failure, and a workspace that disconnected Anthropic files nothing even when the summary exists. An API caller can't use a `digest:` idempotency key. Check now answers instead of waiting out a long `Retry-After`; a scheduled check waits it out and files. On a schedule, each due workspace is checked once per interval, and one broken workspace doesn't stop the others. When the blog is down it says why and files nothing |

**Frontend component tests**

| File | Proves |
|---|---|
| `tickets-page` | Without Jira, the page offers to connect it. Creating a ticket closes the dialog, shows the result and adds the row. A failed create keeps the dialog open with the typed text |
| `tickets-table` | The columns, relative times and row range render. A failed refresh keeps the last list on screen, marked stale |
| `connectors-page` | Connecting Anthropic: a malformed key is caught in the form, a rejected one is shown on the field, and an accepted one shows only its last four characters. A service that rejected its credential asks to reconnect, and the other card is unaffected |
| `digest` | It won't turn on without a project. Check now shows the filed post and links its ticket, and turning it off is saved. With a connector missing, the page says which and links to Connectors; the on switch is disabled and Check now isn't shown, but turning the digest off still works |

**Unit tests**

| File | Proves |
|---|---|
| `secret-masker` (backend) | Every supported secret format is masked, and ordinary text, including near misses, is left alone |
| `blog-source` (backend) | Posts are ordered by date, not position. Dates are found in structured data given as a graph. A post can't close the prompt's fence, however it spells the tag. A redirect to another host is refused, and a page that stops partway is a blog error |
| `summarize-post` (backend) | Only a finished answer is used. The model that actually wrote the summary is reported. A failed call is sorted (a rejected key is reported as such; an account out of credit is recognised from a 402 or a 400 that says so, and any other 400 stays generic), and the provider's error text stays out of the message |
| `config` (backend) | A `DIGEST_INTERVAL_HOURS` that isn't whole hours from 0 to 168 stops the server at startup |

**Not automated**: a real Jira site, a real blog and model call, and end-to-end browser tests. Browser tests would cover the native dialog's top layer and layout at phone width, which jsdom cannot; they were left out to keep the suite fast and free of timing. These were checked by hand.
