# Security

How tenants are kept apart, how credentials are handled, and the secure-coding rules the code follows. What each test proves is in [architecture.md](architecture.md#tests).

## Multi-tenancy

A tenant is a workspace. Registering creates a new tenant with that user as its only member, and every row in the database carries `tenant_id`. Why this model and not per-user data or full organizations is in [design.md](design.md).

Isolation is enforced by structure, not by remembering a filter:

- **One identity per request.** A browser session and an API key authenticate differently, but both resolve to the same `TenantContext { tenantId, actor }` before any handler runs. Everything below the routes receives that context; nothing reads a tenant id from the request body or URL.
- **No query without a tenant.** Tenant data is reached only through repositories bound to one workspace when they're built (`repositories/tenant/`); their methods take no tenant id and every statement filters by the bound one. Code above them can't forget the workspace or pass the wrong one. The only lookups without a tenant are in `repositories/system/`: the ones that establish it (login by email, session by cookie hash, API key by key hash) and the digest's cross-workspace scheduling and shared summary cache. The remaining gap is a filter forgotten inside a new SQL statement; a cross-tenant test catches it today, and Postgres row-level security would in production.
- **Per-tenant uniqueness.** Idempotency keys and deduplication fingerprints are unique per tenant, so two tenants sending the same key or reporting the same identity never collide.
- **Fails closed.** A route that forgot its authentication hook gets no tenant, and reading it throws a 401.

## Sessions and login

How registration, password hashing, sessions and API keys work, and why, is in [auth.md](auth.md). In short:

- Passwords are hashed with scrypt (N=2^17, r=8, p=1, a random salt per password) and compared in constant time. A wrong password and an unknown email get the same answer in the same time. Login and registration are rate limited.
- An email is one account in the whole app, and workspace names are unique, ignoring case.
- The session id is 256 random bits in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` in production); the database stores only its hash. 7 days absolute, 24 hours idle, a new id on every login, deleted on logout.
- CSRF: `SameSite=Lax`, JSON-only bodies, and an `Origin` check on every state-changing request.

## Credentials for outside services

Each workspace connects Jira (email and API token) and Anthropic (API key) with its own credentials. Both are handled the same way, by one `ConnectionService` and a connector per service:

- The credential is sent once over the connect form and checked with the service before anything is stored: Jira with `GET /rest/api/3/myself`, Anthropic by listing its models (no tokens used). A credential the service rejects is never saved.
- Stored encrypted with AES-256-GCM, a random IV per value, the key from `ENCRYPTION_KEY`. The stored value carries a version prefix so the scheme can change later.
- Decrypted in one place only (`ConnectionService.withClient`), and only to build the client about to be used. Never returned by any endpoint and never logged. The UI shows only non-secret details: Jira's site, email and "connected as <display name>"; Anthropic's last four characters.
- If the service starts rejecting the credential, the connection is marked invalid and further calls stop until the user reconnects, instead of retrying a dead credential.
- The server holds no Anthropic key of its own, so one workspace's digest can't spend on another's account, and a key leaked from one workspace isn't everyone's.

**Where the encryption key lives.** `ENCRYPTION_KEY` is 32 random bytes in the git-ignored `.env` file at the repository root. The bootstrap step generates it on the first `npm run dev`, writes the file readable only by its owner, and never overwrites an existing one. The backend refuses to start without a valid key.

The weakness: the key sits on the same machine as the database it protects, so anyone who obtains both can decrypt the stored credentials. That is acceptable for a proof of concept that runs locally. In production the key would come from a secrets manager or KMS, with envelope encryption: each credential is encrypted with a data key, and only the KMS can unwrap that data key, so no usable key ever sits on disk next to the data. There is no key rotation yet: changing `ENCRYPTION_KEY` makes stored credentials unreadable, and each workspace has to reconnect. Rotation would add a key id to the stored prefix, so old values stay readable while new ones use the new key.

**SSRF guard.** The site URL is user input that the server will call, so it could point the server at an internal address. Only `https://<name>.atlassian.net` is accepted, checked by parsing the URL, never by substring match: no credentials and no port other than 443; any path is dropped. What is stored is rebuilt from the parsed host, not the user's text. Redirects are never followed, and every call has a timeout.

## API keys

API keys are this app's own non-human identities. The details are in [auth.md](auth.md#api-keys). In short: shown once and stored as a SHA-256 hash; limited by scopes and an allowed-project list chosen at creation; expire after 90 days by default and can be revoked; rate limited per key; and every way a key can be wrong gets the same 401, so a caller can't probe which keys exist.

## Secret masking

A finding about an exposed credential often contains the credential itself, for example "exposed key: AKIA…" pasted into the description. Jira tickets are widely readable and are copied into notification emails, so forwarding the text unchanged would spread the leak.

- Title, description and identity pass through a masker before anything is sent to Jira or stored, and before any later step can log or echo them.
- Recognized formats: AWS access key ids, GitHub tokens, Slack tokens, Atlassian API tokens, Google API keys, Stripe live keys, IdentityHub API keys, JWTs, PEM private key blocks and `Bearer` header values.
- The masked form keeps the type and the last four characters, for example `[AWS access key ••••WXYZ]`, enough for the responder to tell which key it is. Private key blocks are removed whole.
- The caller is always told. The API response lists `redactions` (`{ type, label, field, count }`), and the UI warns while typing and confirms what was masked after submit.
- Deduplication still works on a masked identity, because the fingerprint is a hash computed before masking and only the hash is stored.
- The list of patterns lives in `contract/`, so the browser warning and the server masking cannot disagree. The masking itself is in the backend (`security/secret-masker.ts`), and only the server's masking is enforced; the browser only warns.
- Limit: pattern matching only catches secrets with a recognizable format. An AWS secret access key or a plain password has none. This is a safety net, not a guarantee, and the UI says so.

## Secure coding

- **Input:** every request body and query is validated by the contract's zod schemas. Unknown fields are rejected, and errors name the field. Bodies are limited to 100 KB.
- **SQL:** every statement is parameterized. Sort orders are chosen from a fixed table in the repository, never built from request text.
- **Output to Jira:** user text is only ever placed in text nodes of Jira's document format, so nothing a user types can become markup, a link or a mention in the ticket.
- **Errors:** every error leaves the API in one shape with a message written for a person. Unexpected errors are logged with their detail and answered with a generic 500; no stack or internal message reaches the client.
- **Logs:** request bodies are never logged, and the `Authorization`, `Cookie` and `Set-Cookie` headers are redacted.
- **Response headers:** `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- **Links:** every link to Jira opens with `rel="noopener noreferrer"`.
- **Secrets in the repository:** `.env` is git-ignored and generated on first run; `.env.example` has no values.
- **Untrusted input to the model:** the blog digest treats the post as untrusted text. It is fenced in tags in the prompt and a post can't close the fence (anything that starts like the tag is defused, whatever follows it), the instructions say nothing inside the tags is an instruction, the model has no tools, and the summary is capped in length. It can only become the description of a ticket whose header, set by the server, says it is AI-written and unreviewed and links the source.
- **The blog digest's reach:** the blog address is server configuration, never request input, and the browser's "Check now" sends no body, so a user can't point the server or the model at anything. The blog is fetched with a timeout and a 2 MB cap, following redirects only on the same host. Each workspace's Anthropic key stays on the server. "Check now" needs a session and passes the Origin check, and is limited to 5 a minute per session; concurrent checks of one workspace share one model call. The provider's own error text (which can include billing state and request ids) goes to the server log, never to a workspace's digest page.
- **The digest's idempotency keys are reserved:** API callers can't send an `Idempotency-Key` starting with `digest:`. Keys share one namespace per workspace, so otherwise a key, even one limited to another project, could claim a post's slot and make the digest link an unrelated ticket.
- **The one table without a tenant id:** `digest_summaries` holds summaries of public blog posts, reused by every workspace. Nothing from a workspace goes into the prompt or the table, so sharing it can't leak anything between workspaces. Reuse never skips a workspace's own connection: each check needs that workspace's working Anthropic key, and a call in flight is shared only within one workspace, so one workspace never sees another's failure.
