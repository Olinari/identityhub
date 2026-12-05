# Authentication

How people and machines prove who they are, and how every request ends up acting for exactly one workspace. How tenants are kept apart after that is in [security.md](security.md#multi-tenancy).

There are two ways in:

| | Who | Credential | Where it's checked |
|---|---|---|---|
| Web app (`/api/*`) | A person in the browser | Session cookie, after email + password | `app.ts`, the `signedIn` hook |
| Public API (`/api/v1/*`) | A scanner, a CI job | API key in `Authorization: Bearer …` | `app.ts`, the public API hook |

Both end in the same `TenantContext { tenantId, actor, allowedProjects }` before any handler runs (`backend/src/security/tenant-context.ts`). Nothing below the routes reads a tenant id from the request.

## Registration

`POST /api/auth/register` with an email, a password and a workspace name. It creates the workspace (tenant) and its first user together, in one transaction.

- **Email:** trimmed and lowercased, so `Alice@Example.com ` and `alice@example.com` are the same address. One email is one account in the whole app (`users.email` is `UNIQUE`), not just within a workspace: login takes only an email, so it must point to exactly one account.
- **Password:** at least 10 characters, at most 200.
- **Workspace name:** required, up to 80 characters, and unique across workspaces, ignoring case: `Acme` and ` acme ` are the same name. A unique index on `tenants (name COLLATE NOCASE)` enforces it.
- **Taken email or name:** a `400` with a message on each field that is taken, so the form can show both at once.
- **Two sign-ups at the same moment:** both can pass the "is it taken?" check while their passwords are hashing. The unique index stops the second insert, and the server then answers it exactly as if it had come later. There's a test for this.

**What registration reveals.** Saying "this email has an account" or "this workspace name is taken" tells a visitor that the account or workspace exists. That is accepted here: someone signing up needs to know why it failed, and the endpoint is rate limited (10 a minute per address). Login, where guessing matters more, reveals nothing (below). A product that must hide its customer list would instead send a "check your email" message whatever happens, which needs email delivery this proof of concept doesn't have.

## Passwords

### How a password is stored

A password is never stored, and can't be recovered from what is stored. The server keeps a slow, salted, one-way hash of it, made with **scrypt** from Node's standard library (`backend/src/security/password.ts`):

```
scrypt$131072$8$1$<salt, base64>$<hash, base64>
       N      r p
```

1. **Normalize** the password to Unicode NFKC, so the same password typed on two keyboards (for example a precomposed `é` and `e` + accent) gives the same hash.
2. **Make a salt:** 16 random bytes, new for every password.
3. **Derive** a 32-byte hash with scrypt from the password and the salt, at cost `N = 2^17`, `r = 8`, `p = 1`.
4. **Store** the algorithm, the cost settings, the salt and the hash together in one column.

### Why scrypt, and why slow on purpose

A plain hash like SHA-256 is built to be fast: billions of guesses a second on a GPU. If the database leaks, every short password falls quickly. A password hash is built to be expensive instead:

- **Slow:** one hash takes about a quarter of a second here (measured: ~260 ms). A user logging in doesn't notice; an attacker making billions of guesses does.
- **Memory-hard:** with these settings each hash needs 128 MiB of memory (`128 × N × r` bytes). GPUs and custom chips are fast because they run thousands of small computations in parallel, and that much memory per guess takes that advantage away.
- **Adjustable:** the cost settings are stored with each hash, so `N` can be raised later. Old hashes still verify with their own settings, and can be rehashed at the next login.

Why scrypt and not Argon2id or bcrypt: Argon2id is the first choice in OWASP's guidance, but Node has no built-in Argon2, and this project keeps to no native modules, so there's nothing to compile on install. scrypt is in Node's `crypto`, is memory-hard, and is also on OWASP's list. bcrypt isn't memory-hard and cuts passwords off at 72 bytes.

Tests use `N = 2^10` so the suite stays fast; everything else is the same.

### What the salt does

The salt is a random value added to the password before hashing, different for every password, and stored right next to the hash. It isn't secret; it doesn't need to be.

- **Same password, different hashes.** Two users who both pick `Summer2026!` get unrelated hashes, so nobody can see from the database that they share a password.
- **No precomputed tables.** An attacker can't hash a list of common passwords once in advance (a "rainbow table") and look the results up, because every stored hash was made with a different salt. They'd need a new table for every salt.
- **One guess, one user.** A guess has to be hashed again for each user's salt, so a database of a million users costs a million times as much to attack as one user.

What the salt doesn't do: make a weak password strong. An attacker with the database can still try guesses against one user's salt. That's what scrypt's cost is for. The salt stops the work being shared across users; the cost makes each guess expensive.

### How a login is checked

The server can't "decrypt" the stored hash. It repeats the work and compares:

1. Read the stored `scrypt$N$r$p$salt$hash` for that email.
2. Hash the password just typed with the same salt and the same settings.
3. Compare the two results with `timingSafeEqual`, which takes the same time however many bytes match, so the comparison's timing reveals nothing.

If they match, the password is right.

### Login gives one answer

A wrong password and an unknown email both get `401 Email or password is incorrect.`, and take the same time: for an unknown email the server still verifies against a dummy hash, so a fast "no such user" doesn't give it away. Login and registration are limited to 10 attempts a minute per address.

## Sessions

After a successful login or registration the browser gets a session cookie.

- **The id:** 32 random bytes (256 bits), in the `ih_session` cookie.
- **The cookie:** `HttpOnly` (page scripts can't read it, so a script injected into the page can't steal it), `SameSite=Lax` (not sent on cross-site form posts), `Secure` in production (HTTPS only), path `/`. All of it is in one file, `backend/src/routes/auth/session-cookie.ts`, which every route and hook uses to set, clear or read the cookie.
- **Storage:** the database keeps only a SHA-256 hash of the id. A leaked database gives no working sessions. A fast hash is fine here, unlike for passwords: the id is 256 random bits, so there is nothing to guess.
- **Expiry:** 7 days after login at most, and 24 hours after the last request. The last-seen time is written at most once a minute.
- **Login always starts a new session id,** so an id an attacker planted in the browser before login is useless after it (session fixation).
- **Logout** deletes the session row, so a copied cookie stops working at once.
- **CSRF:** besides `SameSite=Lax`, every state-changing request (anything but `GET`, `HEAD`, `OPTIONS`) must come from the app's own origin (`Origin`, or `Sec-Fetch-Site` when there's no `Origin`), and bodies must be JSON.

## API keys

API keys are how machines call the public API. They are this product's own non-human identities, so they get the treatment the product recommends for one.

- **Format:** `ihk_<8 hex>_<43 characters>`. The `ihk_<8 hex>` part is a public prefix, shown in Settings so a person can recognize a key; the rest is 32 random bytes.
- **Shown once.** The full key is in the create response only. After that, only the prefix.
- **Stored as a SHA-256 hash,** for the same reason as session ids: 256 random bits can't be guessed, so a slow password hash would add cost and no safety.
- **Least privilege:** each key has scopes (`findings:create`, and `findings:read` only if asked for) and a list of allowed projects, chosen when it's created. Each public route declares the scope it needs, and a key used outside its projects is refused before Jira is called.
- **Expiry and revocation:** 90 days by default; revoking takes effect on the next request. Settings shows when each key was last used.
- **One answer for every bad key:** missing, malformed, unknown, expired and revoked keys all get the same `401`, so a caller can't find out which keys exist.
- **Rate limits:** 60 requests a minute per key, counted by the key itself however the header is spelled; made-up keys are counted by address.

## From credential to workspace

| Credential | `actor` | `allowedProjects` |
|---|---|---|
| Session cookie | `{ type: 'user', id, email }` | all of the workspace's projects |
| API key | `{ type: 'apiKey', id, name }` | the key's project list, or all |
| The blog digest (started by the server; uses the workspace's own Anthropic and Jira connections) | `{ type: 'digest' }` | the one project chosen on the Blog digest page |

The only lookups that run before the workspace is known are the ones that find it: a user by email (login, and the registration checks), a session by cookie hash, a key by key hash. Every other query is filtered by the workspace.

## Not done

- MFA, password reset, email verification, and a check against known-breached passwords
- Rehashing old hashes at login after the cost is raised (the stored format already allows it)
- More than one user per workspace, invitations and roles
- Locking an account after many failed logins (only the per-address rate limit exists)
- OAuth or SSO for signing in
