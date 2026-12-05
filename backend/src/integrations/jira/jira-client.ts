import { fetch } from 'undici';
import type { AdfDocument } from './adf';

export interface JiraCredentials {
  /** Already validated by normalizeJiraSiteUrl. */
  siteUrl: string;
  email: string;
  apiToken: string;
}

export interface JiraClientOptions {
  timeoutMs: number;
}

export interface JiraIssueType {
  id: string;
  name: string;
  subtask: boolean;
}
export interface JiraUser {
  accountId: string;
  displayName: string;
}

export type JiraFailureKind = 'http' | 'timeout' | 'network';

export class JiraError extends Error {
  constructor(
    readonly kind: JiraFailureKind,
    readonly status: number | undefined,
    readonly payload: { errorMessages?: string[]; errors?: Record<string, string> } | undefined,
    readonly retryAfterSeconds?: number,
  ) {
    super(`Jira request failed (${kind}${status ? ` ${status}` : ''})`);
    this.name = 'JiraError';
  }
}

export interface JiraIssueSnapshot {
  status: { name: string; category: 'todo' | 'in_progress' | 'done' };
  summary: string | undefined;
}

function toSnapshot(
  fields: { summary?: string; status?: { name?: string; statusCategory?: { key?: string } } } | undefined,
): JiraIssueSnapshot {
  // Status names are per project; the category key is always "new", "indeterminate" or "done".
  const categoryKey = fields?.status?.statusCategory?.key;
  const category = categoryKey === 'done' ? 'done' : categoryKey === 'indeterminate' ? 'in_progress' : 'todo';
  return { status: { name: fields?.status?.name ?? 'Unknown', category }, summary: fields?.summary };
}

/** Knows Jira's REST API and nothing about findings, tenants or user-facing wording. */
export class JiraClient {
  constructor(
    private readonly credentials: JiraCredentials,
    private readonly options: JiraClientOptions,
  ) {}

  async getMyself(): Promise<{ accountId: string; displayName: string }> {
    const body = await this.request<{ accountId: string; displayName?: string }>('GET', '/rest/api/3/myself');
    return { accountId: body.accountId, displayName: body.displayName ?? this.credentials.email };
  }

  async searchProjects(query: string | undefined): Promise<{ id: string; key: string; name: string }[]> {
    const params = new URLSearchParams({ maxResults: '25', orderBy: 'name' });
    if (query) params.set('query', query);
    const body = await this.request<{ values?: { id: string; key: string; name: string }[] }>(
      'GET',
      `/rest/api/3/project/search?${params.toString()}`,
    );
    return (body.values ?? []).map(({ id, key, name }) => ({ id, key, name }));
  }

  async getCreatableIssueTypes(projectKey: string): Promise<JiraIssueType[]> {
    const body = await this.request<{ issueTypes?: JiraIssueType[] }>(
      'GET',
      `/rest/api/3/issue/createmeta/${encodeURIComponent(projectKey)}/issuetypes`,
    );
    return (body.issueTypes ?? []).map(({ id, name, subtask }) => ({ id, name, subtask: Boolean(subtask) }));
  }

  /** The priority names the project's create screen accepts, or null when the screen has no priority field. */
  async getCreatePriorities(projectKey: string, issueTypeId: string): Promise<string[] | null> {
    const body = await this.request<{
      fields?: { fieldId?: string; allowedValues?: { name?: string }[] }[];
      values?: { fieldId?: string; allowedValues?: { name?: string }[] }[];
    }>(
      'GET',
      `/rest/api/3/issue/createmeta/${encodeURIComponent(projectKey)}/issuetypes/${encodeURIComponent(issueTypeId)}?maxResults=200`,
    );
    const priority = (body.fields ?? body.values ?? []).find((field) => field.fieldId === 'priority');
    if (!priority) return null;
    return (priority.allowedValues ?? []).flatMap((value) => (value.name ? [value.name] : []));
  }

  /** People who can be assigned issues in the project: a person's name or email as the query, or one account id. */
  async searchAssignableUsers(projectKey: string, search: { query: string } | { accountId: string }): Promise<JiraUser[]> {
    const params = new URLSearchParams({ project: projectKey, maxResults: '20' });
    if ('accountId' in search) params.set('accountId', search.accountId);
    else if (search.query) params.set('query', search.query);
    const body = await this.request<
      { accountId?: string; displayName?: string; accountType?: string; active?: boolean }[] | undefined
    >('GET', `/rest/api/3/user/assignable/search?${params.toString()}`);
    // Apps and deactivated people can't own a finding.
    return (body ?? []).flatMap((user) =>
      user.accountId && user.accountType === 'atlassian' && user.active !== false
        ? [{ accountId: user.accountId, displayName: user.displayName ?? user.accountId }]
        : [],
    );
  }

  async assignIssue(issueKey: string, accountId: string): Promise<void> {
    await this.request('PUT', `/rest/api/3/issue/${encodeURIComponent(issueKey)}/assignee`, { accountId });
  }

  async createIssue(input: {
    projectKey: string;
    issueTypeId: string;
    summary: string;
    description: AdfDocument;
    labels: string[];
    priorityName: string | null;
  }): Promise<{ key: string }> {
    const body = await this.request<{ key: string }>('POST', '/rest/api/3/issue', {
      fields: {
        project: { key: input.projectKey },
        issuetype: { id: input.issueTypeId },
        summary: input.summary,
        description: input.description,
        labels: input.labels,
        ...(input.priorityName ? { priority: { name: input.priorityName } } : {}),
      },
    });
    // A success without a readable key (a proxy's HTML page, a cut-off body): the issue may exist, unnamed.
    if (typeof body?.key !== 'string') throw new JiraError('network', undefined, undefined);
    return { key: body.key };
  }

  /** Throws a 404 JiraError if the issue no longer exists. */
  async getIssueSnapshot(issueKey: string): Promise<JiraIssueSnapshot> {
    const body = await this.request<{
      fields?: { summary?: string; status?: { name?: string; statusCategory?: { key?: string } } };
    }>('GET', `/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=status,summary`);
    return toSnapshot(body.fields);
  }

  /** Jira's search index lags behind a create, so "not found" right after one is not proof. */
  async findIssueByLabel(
    projectKey: string,
    label: string,
  ): Promise<{ key: string; snapshot: JiraIssueSnapshot } | undefined> {
    const params = new URLSearchParams({
      // Both values are validated (a project key and a label we generated), never free text.
      jql: `project = "${projectKey}" AND labels = "${label}"`,
      fields: 'summary,status',
      maxResults: '1',
    });
    const body = await this.request<{
      issues?: { key: string; fields?: { summary?: string; status?: { name?: string; statusCategory?: { key?: string } } } }[];
    }>('GET', `/rest/api/3/search/jql?${params.toString()}`);
    const issue = body.issues?.[0];
    if (!issue) return undefined;
    return { key: issue.key, snapshot: toSnapshot(issue.fields) };
  }

  async addComment(issueKey: string, body: AdfDocument): Promise<void> {
    await this.request('POST', `/rest/api/3/issue/${encodeURIComponent(issueKey)}/comment`, { body });
  }

  private async request<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
    const { siteUrl, email, apiToken } = this.credentials;
    let response;
    let text: string;
    try {
      response = await fetch(`${siteUrl}${path}`, {
        method,
        headers: {
          accept: 'application/json',
          authorization: `Basic ${Buffer.from(`${email}:${apiToken}`).toString('base64')}`,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        // A redirect could lead off the allowlisted host, so it is never followed.
        redirect: 'manual',
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      // Inside the try: a body that stalls after the status line is a lost answer like any other.
      text = await response.text();
    } catch (error) {
      const name = error instanceof Error ? error.name : '';
      throw new JiraError(name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'network', undefined, undefined);
    }

    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }

    if (response.status < 200 || response.status >= 300) {
      const retryAfter = Number(response.headers.get('retry-after'));
      throw new JiraError(
        'http',
        response.status,
        json as JiraError['payload'],
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
      );
    }
    return json as T;
  }
}
