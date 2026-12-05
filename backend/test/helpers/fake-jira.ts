import type { MockAgent } from 'undici';

export const JIRA_SITE = 'https://test.atlassian.net';
export const JIRA_EMAIL = 'jira-user@example.com';
export const JIRA_TOKEN = 'jira-api-token-for-tests-0123456789';

export interface RecordedRequest {
  method: string;
  path: string;
  body: any;
  authorization: string | undefined;
}

interface ForcedResponse {
  match: (request: RecordedRequest) => boolean;
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
  /** How many more requests it answers. Undefined: until cleared. */
  remaining?: number;
}

interface Reply {
  statusCode: number;
  data: unknown;
  headers?: Record<string, string>;
}

/** Jira Cloud at the network boundary, so the real JiraClient, URL allowlist and error mapping all run. */
export class FakeJira {
  readonly requests: RecordedRequest[] = [];
  readonly comments: { issueKey: string; body: any }[] = [];
  readonly issues = new Map<string, { state: 'open' | 'in_progress' | 'done'; fields: any }>();

  /** 'error' drops every connection. */
  mode: 'normal' | 'error' = 'normal';
  /**
   * 'lost': created, but a gateway answers 504. 'garbled': created, but the 201 body is a proxy's HTML page.
   * 'dropped': the connection fails before Jira does anything.
   */
  createAnswer: 'normal' | 'lost' | 'garbled' | 'dropped' = 'normal';
  /** false: Jira's search index lags behind, so search finds nothing. */
  searchIndexed = true;
  validAuthorization = `Basic ${Buffer.from(`${JIRA_EMAIL}:${JIRA_TOKEN}`).toString('base64')}`;
  projects = [
    { id: '10000', key: 'SEC', name: 'Security' },
    { id: '10001', key: 'OPS', name: 'Operations' },
  ];
  issueTypes: Record<string, { id: string; name: string; subtask: boolean }[]> = {
    SEC: [
      { id: '10010', name: 'Sub-task', subtask: true },
      { id: '10011', name: 'Bug', subtask: false },
      { id: '10012', name: 'Task', subtask: false },
    ],
    OPS: [{ id: '10020', name: 'Story', subtask: false }],
  };
  /** Priorities on each project's create screen. OPS has no priority field. */
  priorities: Record<string, string[]> = { SEC: ['Highest', 'High', 'Medium', 'Low', 'Lowest'] };
  /** People who can be assigned in every project. The app account is never offered as an owner. */
  people = [
    { accountId: 'acc-dana', displayName: 'Dana Levi', emailAddress: 'dana@example.com', accountType: 'atlassian', active: true },
    { accountId: 'acc-dan', displayName: 'Dan Cohen', emailAddress: 'dan@example.com', accountType: 'atlassian', active: true },
    { accountId: 'acc-bot', displayName: 'Deploy Bot', emailAddress: undefined, accountType: 'app', active: true },
  ];

  private readonly forced: ForcedResponse[] = [];
  private readonly counters = new Map<string, number>();

  constructor(agent: MockAgent) {
    const pool = agent.get(JIRA_SITE);
    const any = { method: () => true };
    const isCreate = (path: string) => this.mode === 'normal' && path === '/rest/api/3/issue';
    pool
      .intercept({ method: 'POST', path: (path) => isCreate(path) && this.createAnswer === 'dropped' })
      .replyWithError(new Error('connection reset'))
      .persist();
    pool
      .intercept({ method: 'POST', path: (path) => isCreate(path) && this.createAnswer === 'lost' })
      .reply((options) => {
        this.handle(this.record(options));
        return { statusCode: 504, data: { message: 'Gateway Timeout' } };
      })
      .persist();
    pool
      .intercept({ method: 'POST', path: (path) => isCreate(path) && this.createAnswer === 'garbled' })
      .reply((options) => {
        this.handle(this.record(options));
        return {
          statusCode: 201,
          data: '<html><body>Request accepted</body></html>',
          responseOptions: { headers: { 'content-type': 'text/html' } },
        };
      })
      .persist();
    pool
      .intercept({ ...any, path: () => this.mode === 'error' })
      .replyWithError(new Error('connection refused'))
      .persist();
    pool
      .intercept({ ...any, path: () => this.mode === 'normal' })
      .reply((options) => {
        const reply = this.handle(this.record(options));
        return {
          statusCode: reply.statusCode,
          data: reply.data as object,
          responseOptions: { headers: { 'content-type': 'application/json', ...reply.headers } },
        };
      })
      .persist();
  }

  private record(options: { method: string; path: string; body?: unknown; headers?: unknown }): RecordedRequest {
    const headers = options.headers as Record<string, string>;
    return {
      method: options.method,
      path: options.path,
      body: typeof options.body === 'string' && options.body ? JSON.parse(options.body) : undefined,
      authorization: headers.authorization,
    };
  }

  /** Makes matching requests fail with `status`, `times` times or until the fake is reset. */
  fail(
    match: ForcedResponse['match'],
    status: number,
    options: { body?: unknown; headers?: Record<string, string>; times?: number } = {},
  ): void {
    this.forced.push({ match, status, body: options.body, headers: options.headers, remaining: options.times });
  }

  clearFailures(): void {
    this.forced.length = 0;
  }

  get writes(): RecordedRequest[] {
    return this.requests.filter((request) => request.method === 'POST');
  }

  get createdIssues(): RecordedRequest[] {
    return this.requests.filter((request) => request.method === 'POST' && request.path === '/rest/api/3/issue');
  }

  private handle(request: RecordedRequest): Reply {
    this.requests.push(request);

    if (request.authorization !== this.validAuthorization) {
      return { statusCode: 401, data: { errorMessages: ['Client must be authenticated to access this resource.'] } };
    }
    const forced = this.forced.find((candidate) => candidate.remaining !== 0 && candidate.match(request));
    if (forced) {
      if (forced.remaining !== undefined) forced.remaining -= 1;
      return {
        statusCode: forced.status,
        data: forced.body ?? { errorMessages: ['forced failure'], errors: {} },
        headers: forced.headers,
      };
    }

    const url = new URL(request.path, JIRA_SITE);
    const path = url.pathname;

    if (request.method === 'GET' && path === '/rest/api/3/myself') {
      return { statusCode: 200, data: { accountId: 'acc-1', displayName: 'Jira User', emailAddress: JIRA_EMAIL } };
    }

    if (request.method === 'GET' && path === '/rest/api/3/project/search') {
      const query = (url.searchParams.get('query') ?? '').toLowerCase();
      const values = this.projects.filter(
        (project) => project.key.toLowerCase().includes(query) || project.name.toLowerCase().includes(query),
      );
      return { statusCode: 200, data: { values, total: values.length, isLast: true } };
    }

    const createMeta = /^\/rest\/api\/3\/issue\/createmeta\/([^/]+)\/issuetypes$/.exec(path);
    if (request.method === 'GET' && createMeta) {
      const types = this.issueTypes[createMeta[1]!];
      return types
        ? { statusCode: 200, data: { issueTypes: types } }
        : { statusCode: 404, data: { errorMessages: ['No project could be found with key.'], errors: {} } };
    }

    const createFields = /^\/rest\/api\/3\/issue\/createmeta\/([^/]+)\/issuetypes\/([^/]+)$/.exec(path);
    if (request.method === 'GET' && createFields) {
      const priorities = this.priorities[createFields[1]!];
      const fields = [
        { fieldId: 'summary', required: true },
        ...(priorities ? [{ fieldId: 'priority', required: false, allowedValues: priorities.map((name) => ({ name })) }] : []),
      ];
      return { statusCode: 200, data: { fields, total: fields.length } };
    }

    if (request.method === 'GET' && path === '/rest/api/3/user/assignable/search') {
      const accountId = url.searchParams.get('accountId');
      const query = (url.searchParams.get('query') ?? '').toLowerCase();
      const found = this.people.filter((person) =>
        accountId
          ? person.accountId === accountId
          : person.displayName.toLowerCase().includes(query) || (person.emailAddress ?? '').startsWith(query),
      );
      return { statusCode: 200, data: found };
    }

    const assignee = /^\/rest\/api\/3\/issue\/([^/]+)\/assignee$/.exec(path);
    if (request.method === 'PUT' && assignee) {
      const issue = this.issues.get(assignee[1]!);
      if (!issue) return { statusCode: 404, data: { errorMessages: ['Issue does not exist'] } };
      if (!this.people.some((person) => person.accountId === request.body.accountId)) {
        return { statusCode: 400, data: { errorMessages: [], errors: { assignee: 'User cannot be assigned issues.' } } };
      }
      issue.fields.assignee = { accountId: request.body.accountId };
      return { statusCode: 204, data: undefined };
    }

    if (request.method === 'POST' && path === '/rest/api/3/issue') {
      const projectKey: string = request.body.fields.project.key;
      const next = (this.counters.get(projectKey) ?? 0) + 1;
      this.counters.set(projectKey, next);
      const key = `${projectKey}-${next}`;
      this.issues.set(key, { state: 'open', fields: request.body.fields });
      return { statusCode: 201, data: { id: String(20000 + next), key, self: `${JIRA_SITE}/rest/api/3/issue/${key}` } };
    }

    if (request.method === 'GET' && path === '/rest/api/3/search/jql') {
      const jql = url.searchParams.get('jql') ?? '';
      const project = /project = "([^"]+)"/.exec(jql)?.[1];
      const label = /labels = "([^"]+)"/.exec(jql)?.[1];
      const issues = this.searchIndexed
        ? [...this.issues.entries()]
            .filter(([, issue]) => issue.fields.project.key === project && issue.fields.labels?.includes(label))
            .map(([key, issue]) => ({ key, fields: { summary: issue.fields.summary, status: statusOf(issue.state) } }))
        : [];
      return { statusCode: 200, data: { issues, isLast: true } };
    }

    const comment = /^\/rest\/api\/3\/issue\/([^/]+)\/comment$/.exec(path);
    if (request.method === 'POST' && comment) {
      if (!this.issues.has(comment[1]!)) return { statusCode: 404, data: { errorMessages: ['Issue does not exist'] } };
      this.comments.push({ issueKey: comment[1]!, body: request.body.body });
      return { statusCode: 201, data: { id: String(30000 + this.comments.length) } };
    }

    const issue = /^\/rest\/api\/3\/issue\/([^/]+)$/.exec(path);
    if (request.method === 'GET' && issue) {
      const found = this.issues.get(issue[1]!);
      if (!found) {
        return {
          statusCode: 404,
          data: { errorMessages: ['Issue does not exist or you do not have permission to see it.'] },
        };
      }
      return {
        statusCode: 200,
        data: { key: issue[1], fields: { status: statusOf(found.state), summary: found.fields.summary } },
      };
    }

    return { statusCode: 404, data: { errorMessages: ['not found'] } };
  }
}

function statusOf(state: 'open' | 'in_progress' | 'done') {
  return {
    open: { name: 'To Do', statusCategory: { key: 'new' } },
    in_progress: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
    done: { name: 'Done', statusCategory: { key: 'done' } },
  }[state];
}
