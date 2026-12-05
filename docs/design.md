# Design

How each requirement in the brief was read, then the main choices, what they were chosen over, and what they cost. Each is a trade-off made for this proof of concept, with what would change in production.

## Requirements and how they were read

### Running it

**Asked:** Runnable in the easiest, most frictionless way possible. You define the stack.

- Read as: a reviewer with Node.js installed runs two commands and nothing else. No database server, no Docker, no keys to generate, no Atlassian app to register.
- That one sentence drove several later choices: SQLite built into Node, scrypt from Node's standard library instead of a native argon2 module, an encryption key generated on first run, and Jira API tokens instead of OAuth.
- Jira itself is the one outside service that can't be avoided. The tests don't need it: they run against a fake Jira, so `npm test` works offline.

### 1. Login, sessions, concurrent users, Jira after login

**Asked:** User login and logout. Secure session management. Multiple concurrent users without data interference. Integrate with Jira after logon.

- **"Without data interference"** was read as tenant isolation, not just separate logins, and the review criteria name it outright: "proper handling of multi-tenancy". One customer must never see or affect another's tickets, keys or Jira connection. The brief doesn't say what a tenant is; here each registration creates a workspace, and every query is scoped to it. Organizations with invited members are left out of scope ([scope.md](scope.md)).
- **Concurrent use within one workspace** also had to be safe: two reports of the same problem at once create one ticket, and a double-clicked submit creates one ticket.
- **"Secure session management"** was read as server-side sessions the server can revoke (logout really ends the session), stored as hashes, with idle and absolute expiry. Stateless tokens were not used, because they can't be revoked before they expire.
- **"Integrate with Jira after logon"** was read as a per-workspace connection set up in the app, verified with Jira before it is saved, and fixable in place when Jira starts rejecting it.

### 2. Create an NHI finding ticket

**Asked:** User selects / writes a Jira project from their connected workspace, and fills out a form: Title (summary), Description.

- **"Selects / writes"** became one control: a searchable list of the projects the connected account can see, which also accepts a typed project key the search didn't return.
- **Title and description** are the required fields, as in the brief. Identity, finding type and severity were added as optional fields, because a finding without the identity it concerns can't be recognized when it is reported again. What each field becomes in Jira is in [scope.md](scope.md).
- **What the ticket can contain** needed thought: a finding about an exposed credential often includes the credential, and a Jira ticket would spread it. Known secret formats are masked before anything leaves the app.

### 3. Recent tickets

**Asked:** The 10 most recent tickets created from this app in the selected project, with title and creation time, each opening the Jira issue in a new tab. A mockup adds severity, status, sorting, paging, and loading, empty and error states.

- **"Created from this app"** decided the data source: IdentityHub's own records, not a Jira search. Only the app knows exactly which tickets it created and for which workspace; a Jira search can't tell, and lags behind new tickets.
- **The mockup's Status column** can only be right if it comes from Jira, since people move tickets there. So the list combines both sources: which tickets from our records, their status and title from Jira.
- **"10 most recent"** became the first page of a paged list, as the mockup's "Rows 1–10 of 27" and its Previous/Next buttons show.
- **The mockup's error state, "last list stays, marked stale",** also applies when Jira is down: the list still loads, with the last known statuses and a notice.

### 4. REST API for external systems

**Asked:** An endpoint that lets scanners and CI/CD pipelines create NHI finding tickets. REST conventions, an API key, appropriate status codes and error messages, validated input.

- **The callers are machines that retry and repeat.** That led to two additions: an `Idempotency-Key` header so a retried request can't create a second ticket, and deduplication so tonight's scan doesn't reopen what last night's already reported.
- **"Require API key"** was read as keys being identities to manage, not shared passwords: shown once, stored hashed, limited to chosen projects, expiring, revocable, and showing when they were last used.
- **Status codes** tell the caller what to do next: fix the request (400, 403, 422), fix the key (401), fix the Jira connection or wait for an unconfirmed create to settle (409), or retry later (429, 502, 504). A 201 means a ticket was created; a 200 means an existing one was returned.
- **A scanner needs to check back.** Filing a ticket is only half of a scanner's job; it also needs to know whether the problem is being handled. The 201 carries a `Location`, and `GET /api/v1/findings/{id}` returns the ticket with its current Jira status. Reading is a separate permission (`findings:read`), off by default, so a key that only files tickets can't read any.

### Bonus: NHI blog digest

**Asked:** Build an automation feature, "NHI Blog Digest": fetch the most recent blog post, summarize it with AI, create a Jira ticket with the title and summary. Any trigger.

- **"Automation feature"** was read as part of the product, not a script beside it: a workspace turns it on on its own page, picks a project, and the server files new posts on a schedule. "Check now" is the manual trigger.
- **"AI-powered"** needs a model key, and it was read as the workspace's, like its Jira token: each workspace connects Anthropic on the Connectors page, and the digest runs on that key. See [connectors](#connectors-one-model-for-every-outside-credential).
- **Automatic means nobody reads the summary first,** so the ticket says so itself: the server adds the source link and "written by an AI model and not reviewed by a person" as header lines the summary can't remove.
- **A schedule repeats itself,** so a post is filed once per workspace (the post URL is the idempotency key) and summarized once for all of them (a shared cache), and a passing Jira failure is retried with backoff because nobody is there to click again.
- **"Most recent"** needed care: the blog has no feed, and a pinned post sits above newer ones, so posts are ordered by their published date, not their position. On a schedule, "the most recent post" also isn't enough: two posts can come out between checks (the real blog has two with the same timestamp), and the older would never be filed. So each check files every post newer than the last one filed, oldest first, and a newly turned-on workspace starts from the newest post, not the back catalogue.
- **The post is untrusted input to the model,** so it is fenced off in the prompt and can't close the fence, the model has no tools, and the summary is capped in length.


## Decisions

### Jira authentication: API token, not OAuth

| | API token | OAuth 2.0 (3LO) |
|---|---|---|
| Reviewer setup | Paste three values | Register an Atlassian developer app, set a callback URL |
| Access scope | Everything the user can do | Scoped, revocable per app |
| Code | Small | Redirect flow, token refresh, state/PKCE |

The API token was chosen because the brief asks for the most frictionless setup. Its cost is breadth: a token can do whatever its Jira user can, which is why it is verified before saving, encrypted at rest, never returned, and why a dedicated low-privilege Jira account is recommended. OAuth is the production path. All Jira calls go through `JiraClient`, which builds the `Authorization` header in one place, so switching means changing that header and adding the redirect flow, not touching the services.

**Why not also accept scoped API tokens.** Atlassian also issues API tokens limited to chosen scopes. They use the same REST API, but through Atlassian's gateway (`https://api.atlassian.com/ex/jira/{cloudId}`) instead of the site address. The base URL is the easy part. The cost is supporting two kinds of credential side by side:

- Every connection has to know which kind it holds and call the matching address, with the `cloudId` looked up and kept for scoped ones.
- A scoped token can be refused for a missing scope, at connect time or months later when someone edits its scopes in Atlassian. "Missing scope" has to be told apart from "bad token", which today marks the connection broken, and the message has to name the scope.
- A workspace that swaps one kind for the other has to switch addresses cleanly, without stale state from the old kind.
- Every Jira call (connect, project search, create, comment, status, settling a lost answer) needs testing with both kinds.

That's real ongoing overhead for a partial gain: a scoped token is still long-lived and tied to one person, which is the actual problem, and OAuth solves it. So the app supports one kind, the classic token, and the next step is OAuth rather than a second kind of token. Its gateway address is the same one scoped tokens use, so that part of the work isn't lost.

### Creating a ticket: the intent is saved first

Creating a ticket writes to two systems, Jira and our database, and either can fail between the two writes. If Jira is called first and our save comes second, a lost answer or a crash leaves a ticket in Jira that IdentityHub does not know about: it never appears in the list, and a retry creates a second one. So the order is reversed:

1. Save the finding as `creating`, holding the idempotency key and the fingerprint. From this moment a retry or a repeat report finds this attempt.
2. Call Jira. The issue carries a label unique to the finding, `identityhub-ref-<finding id>`.
3. Jira confirms: the row becomes `created` with the issue key. Only now does the API answer 201.
4. Jira refuses (4xx, or the request never got as far as the create): the row is removed. Nothing exists anywhere, and the key can be used again.
5. Anything other than a clear refusal once the create was sent (a timeout, a dropped connection, a 5xx, a reply that can't be read): Jira may have created the issue. The row is marked `unknown` and the caller is told the outcome is unconfirmed, not that nothing was created.

An `unknown` row, or a `creating` row left behind by a crash, is settled by searching Jira for its reference label:

- Found: the row becomes `created` with that issue. A retry with the same key gets it back as a replay, a repeat report counts as a repeat, and the tickets list shows it.
- Not found: Jira's search index can lag a few seconds behind a create, so "not found" is only believed once the attempt is two minutes old; then the row is removed and a retry creates the ticket. Before that, a retry gets `409 ticket_creation_unconfirmed` ("try again in a couple of minutes") instead of a guess that could duplicate the ticket.
- The tickets list settles unresolved rows of its project each time it loads, so a ticket Jira did create appears even if nobody retries.

Only `created` rows are listed or counted. The reference label is the only way to find an issue whose key we never received: Jira cannot search on our own ids otherwise (indexed issue properties need a Jira app). The cost is one extra label on each issue.

### Which tickets exist, and what state they are in

The tickets list combines two sources, each used for what it is the authority on:

| Question | Source | Why |
|---|---|---|
| Which tickets did this app create? | IdentityHub's own `findings` table | It is exactly "created from this app", it is tenant-scoped by construction, and a new ticket is listed immediately. A Jira search lags behind writes and cannot tell which tenant a labelled issue belongs to |
| What is each ticket's status and title now? | Jira | People move and rename tickets in Jira, not here |

For the rows on the requested page, status and title are read from Jira when IdentityHub's copy is more than a minute old, or always on Refresh. Only those rows are asked about, so a page costs at most 10 small Jira reads. The copy is stored, which is also what makes sorting by status possible in SQL, and what lets the list still load, marked stale, when Jira is down.

### Idempotency and deduplication are different problems

An idempotency key says "this is the same request, sent again": a double click, a retry after a timeout. A fingerprint says "this is the same problem, reported again": tonight's scan finding what last night's found. They are handled separately, and a request can hit either. An idempotency key only replays the request it was first used with: the same key with a different request, including one for another project, gets `422 idempotency_key_reused` instead of someone else's ticket.

There is no lock. The finding is saved before Jira is called, with `INSERT … ON CONFLICT DO NOTHING`, and partial unique indexes allow one active finding per `(tenant_id, fingerprint)` and one per `(tenant_id, idempotency_key)`. When two identical reports arrive together, only one is saved and calls Jira; the other gets a 409 and its retry counts as a repeat or a replay. The guard is in the database, so it holds with several instances too.

### Tenancy model

A tenant is a workspace; registering creates one with a single user.

- **Not plain per-user data:** isolation between customers is the core security property here, and a named tenant makes that boundary a concept in the schema and the code rather than a side effect of user ids.
- **Not full organizations:** invitations and roles are real work and outside a proof of concept. The schema already allows several users per tenant, so adding them later needs no migration.

How the boundary is enforced is in [security.md](security.md#multi-tenancy).

### Database: SQLite with plain SQL

- **SQLite through Node's built-in `node:sqlite`:** no database server to run and no native module to compile, so `npm install && npm run dev` is the whole setup. The cost is one process on one machine.
- **No ORM:** eight tables, all SQL in the repository classes, every statement parameterized. An ORM would add a dependency and a build step without removing code worth removing.
- **Moving to Postgres** means rewriting the repository files and the migrations. No other code contains SQL.

### Password hashing: scrypt

argon2id is the first choice where a native module is acceptable. scrypt from Node's standard library was chosen so that installing the project never compiles anything. The cost parameters are stored with each hash, so they can be raised, or the scheme replaced, without invalidating existing passwords.

### Backend framework: Fastify

Scoped plugins, structured logging with redaction, and in-process request injection for tests are built in. Scoped plugins are what let the session check apply to `/api/*` and the API-key check to `/api/v1/*` without either leaking into the other. Request validation uses the contract's zod schemas rather than Fastify's own, so the frontend and backend validate with the same code. Express would have needed most of this added by hand; NestJS would have enforced the same layering with far more framework than a proof of concept needs.

### Frontend choices

The detail is in [frontend.md](frontend.md). In short:

- **Suspense for reads, transitions for updates,** instead of `isLoading` branches: data is never undefined in a component, and paging or sorting keeps the old rows on screen instead of flashing a skeleton.
- **No global store:** server data lives in React Query, view state in the URL, and the rest locally. A store would keep a second copy of server data to keep in sync.
- **Not optimistic:** a new ticket appears only once Jira confirms it, because the request can end as "already open" and a ticket shown too early might have to be taken back.
- **The browser's native `<dialog>`** instead of a dialog library: the platform now provides the top layer, the inert background, Escape handling and focus return.

### The blog digest is a workspace automation on the shared create path

The first version was a separate program calling the public API. It was a fair answer to "any trigger", but invisible in the product, set up by hand with three environment variables, and it filed AI text into Jira with nobody the wiser. As a feature inside the app it is turned on per workspace on its own page, shows its last result, and files through the same create path as every other ticket, so masking, saving first and the tickets list all apply without new code.

What it costs: the backend calls the blog and Anthropic, and one table (`digest_summaries`) has no tenant id. That is deliberate and safe: the table holds only summaries of public posts, and nothing from a workspace goes into the prompt. The schedule runs in the API process, which is fine for one server; several servers would need one of them chosen to run it. The timer only asks which workspaces are due; the answer comes from each workspace's last check in the database, so restarts don't reset or repeat anything.

### Connectors: one model for every outside credential

The first digest used one Anthropic key in the server's `.env`, while Jira was connected per workspace in the app. That made two ways to hold a credential, and the server's key was the odd one: every workspace's summaries billed to it, a workspace couldn't bring its own, and when it failed the message could only say "an administrator needs to check the server". So Anthropic became a connector like Jira, and both share one model:

- **A `Connector` per service** says only what differs: the input it takes, how to check a credential before saving it, how to build a client, which error means the credential stopped working, and how errors are worded. Jira's is email and token, checked with `GET /myself`; Anthropic's is a key, checked by listing the models, which costs nothing.
- **One `ConnectionService`** does what's the same: encrypt, store, describe without the secret, mark invalid when the service says no, and hand code a ready client. Code that uses a service asks for a client (`withClient(tenantId, 'anthropic', …)`) and never sees a credential.
- **One `connections` table** keyed by workspace and service, with the non-secret details as JSON that the service's own schema checks on every read. A table per service would type each column in SQL, but every new service would then need a migration, a repository and a service of its own. The details are small, read whole, and never queried by field, so JSON costs little here.
- **One page and one card frame** in the UI: the three states (not connected, connected, rejected) look and behave the same for every service, and the digest's page asks the same connector data what it needs.

What it costs: the server can't run the digest for a workspace that hasn't connected Anthropic, so the digest has a setup step; the page says which connector is missing and links to it. API keys stayed in Settings: they are credentials others use to call IdentityHub, the opposite direction, so they don't fit this model. Supporting a second kind of credential for one service (for example Atlassian's scoped tokens) would mean two connectors' worth of checks and errors behind one card; see [Jira authentication](#jira-authentication-api-token-not-oauth).

### What would change in production

- OAuth for Jira, and the encryption key in a KMS with envelope encryption and rotation.
- Postgres instead of SQLite; the rate limiter moved into shared storage, and the digest schedule run by one instance at a time (a database lock) or an external scheduler, so several API instances can run.
- An audit log of who connected Jira, created or revoked keys, and created tickets.
- A production build and deployment, with `Secure` cookies and HTTPS end to end.
