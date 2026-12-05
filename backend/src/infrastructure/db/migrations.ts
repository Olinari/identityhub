/** Append a new entry to change the schema; never edit one that has shipped. */
export interface Migration {
  id: string;
  sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    id: '001_initial',
    sql: `
      CREATE TABLE tenants (
        id          TEXT PRIMARY KEY,
        name        TEXT NOT NULL,
        created_at  TEXT NOT NULL
      );
      CREATE UNIQUE INDEX tenants_name ON tenants (name COLLATE NOCASE);

      CREATE TABLE users (
        id             TEXT PRIMARY KEY,
        tenant_id      TEXT NOT NULL REFERENCES tenants(id),
        email          TEXT NOT NULL UNIQUE,
        password_hash  TEXT NOT NULL,
        created_at     TEXT NOT NULL
      );

      -- Only a hash of the session id is stored, so a copy of this table can't impersonate anyone.
      CREATE TABLE sessions (
        id_hash       TEXT PRIMARY KEY,
        user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        tenant_id     TEXT NOT NULL REFERENCES tenants(id),
        created_at    TEXT NOT NULL,
        expires_at    TEXT NOT NULL,
        last_seen_at  TEXT NOT NULL
      );

      -- One row per outside service a workspace connects (Jira, Anthropic).
      -- settings: the service's non-secret details as JSON. secret_enc: AES-256-GCM.
      CREATE TABLE connections (
        tenant_id    TEXT NOT NULL REFERENCES tenants(id),
        provider     TEXT NOT NULL CHECK (provider IN ('jira', 'anthropic')),
        settings     TEXT NOT NULL,
        secret_enc   TEXT NOT NULL,
        status       TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invalid')),
        verified_at  TEXT NOT NULL,
        created_by   TEXT NOT NULL REFERENCES users(id),
        PRIMARY KEY (tenant_id, provider)
      );

      -- allowed_projects is a JSON array of project keys; NULL means all projects.
      CREATE TABLE api_keys (
        id                TEXT PRIMARY KEY,
        tenant_id         TEXT NOT NULL REFERENCES tenants(id),
        name              TEXT NOT NULL,
        prefix            TEXT NOT NULL,
        key_hash          TEXT NOT NULL UNIQUE,
        scopes            TEXT NOT NULL,
        allowed_projects  TEXT,
        created_by        TEXT NOT NULL REFERENCES users(id),
        created_at        TEXT NOT NULL,
        expires_at        TEXT,
        last_used_at      TEXT,
        revoked_at        TEXT
      );
      CREATE INDEX api_keys_by_tenant ON api_keys (tenant_id, created_at DESC);

      CREATE TABLE findings (
        id                     TEXT PRIMARY KEY,
        tenant_id              TEXT NOT NULL REFERENCES tenants(id),
        project_key            TEXT NOT NULL,
        -- Written before Jira is called ('creating'), a ticket once Jira confirms ('created').
        -- 'unknown': Jira was asked but never answered, so the issue may or may not exist.
        state                  TEXT NOT NULL CHECK (state IN ('creating', 'created', 'unknown')),
        state_changed_at       TEXT NOT NULL,
        issue_key              TEXT,
        issue_url              TEXT,
        title                  TEXT NOT NULL,
        identity               TEXT,
        finding_type           TEXT NOT NULL,
        severity               TEXT NOT NULL DEFAULT 'medium',
        fingerprint            TEXT,
        active                 INTEGER NOT NULL DEFAULT 1,
        occurrence_count       INTEGER NOT NULL DEFAULT 1,
        last_seen_at           TEXT NOT NULL,
        last_commented_at      TEXT,
        previous_issue_key     TEXT,
        -- A cached copy of the ticket's Jira status, refreshed when the list is read.
        jira_status_name       TEXT,
        jira_status_category   TEXT,
        status_checked_at      TEXT,
        source                 TEXT NOT NULL CHECK (source IN ('ui', 'api', 'digest')),
        created_by_user_id     TEXT REFERENCES users(id),
        created_by_api_key_id  TEXT REFERENCES api_keys(id),
        idempotency_key        TEXT,
        created_at             TEXT NOT NULL,
        -- Tells a retry from a reused Idempotency-Key with a different request.
        request_hash           TEXT
      );
      CREATE INDEX findings_recent ON findings (tenant_id, project_key, state, created_at DESC);
      -- The same request sent twice maps to one finding; reserved rows count, so a retry finds the earlier attempt.
      CREATE UNIQUE INDEX findings_idempotency
        ON findings (tenant_id, idempotency_key)
        WHERE idempotency_key IS NOT NULL;
      -- At most one open ticket per problem (identity + finding type + project) per tenant.
      CREATE UNIQUE INDEX findings_active_fingerprint
        ON findings (tenant_id, fingerprint)
        WHERE active = 1 AND fingerprint IS NOT NULL;

      -- Whether a workspace has the blog digest on, where its tickets go, and how its last check went.
      CREATE TABLE digest_settings (
        tenant_id        TEXT PRIMARY KEY REFERENCES tenants(id),
        enabled          INTEGER NOT NULL DEFAULT 0,
        project_key      TEXT,
        updated_by       TEXT REFERENCES users(id),
        updated_at       TEXT NOT NULL,
        last_run_at      TEXT,
        last_outcome     TEXT CHECK (last_outcome IN ('filed', 'already_filed', 'failed')),
        last_post_title  TEXT,
        last_post_url    TEXT,
        last_issue_key   TEXT,
        last_issue_url   TEXT,
        last_error       TEXT
      );

      -- Summaries of public blog posts, shared by every workspace: the one table without a
      -- tenant_id, on purpose, since nothing from any workspace goes into the prompt.
      CREATE TABLE digest_summaries (
        post_url        TEXT NOT NULL,
        model           TEXT NOT NULL,
        prompt_version  INTEGER NOT NULL,
        summary         TEXT NOT NULL,
        written_by      TEXT NOT NULL,   -- the model that answered, which may be a fallback
        created_at      TEXT NOT NULL,
        PRIMARY KEY (post_url, model, prompt_version)
      );
    `,
  },
  {
    id: '002_finding_owner',
    sql: `
      -- Who a ticket went to, as Jira named them, and whether Jira let us assign them.
      ALTER TABLE findings ADD COLUMN owner_name TEXT;
      ALTER TABLE findings ADD COLUMN owner_assigned INTEGER;
    `,
  },
];
