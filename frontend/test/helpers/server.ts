import type {
  AnthropicConnectionDto,
  ApiErrorBody,
  FindingDto,
  FindingListResponse,
  JiraConnectionDto,
  ProjectDto,
  SessionDto,
} from '@identityhub/contract';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

/** The API, faked at the network boundary. The real fetch wrapper and query layer run. */
export const server = setupServer();

const session: SessionDto = {
  user: { id: 'user-1', email: 'dana@example.com' },
  tenant: { id: 'tenant-1', name: 'Example Security' },
};

const activeConnection: JiraConnectionDto = {
  connected: true,
  siteUrl: 'https://example.atlassian.net',
  accountEmail: 'dana@example.com',
  displayName: 'Dana Example',
  status: 'active',
  verifiedAt: '2026-12-01T10:00:00.000Z',
};

const activeAnthropic: AnthropicConnectionDto = {
  connected: true,
  keyHint: 'wxyz',
  status: 'active',
  verifiedAt: '2026-12-01T10:00:00.000Z',
};

const projects: ProjectDto[] = [{ id: '10001', key: 'SEC', name: 'NHI Findings' }];

export function apiError(status: number, code: string, message: string) {
  const body: ApiErrorBody = { error: { code, message } };
  return HttpResponse.json(body, { status });
}

/**
 * The instant every fixture is dated from. Fixtures never read the real clock,
 * so tests that freeze Date at this instant see exactly "3 minutes ago".
 */
export const FIXED_NOW = Date.parse('2026-12-02T12:00:00.000Z');

const minutesAgo = (minutes: number) => new Date(FIXED_NOW - minutes * 60_000).toISOString();
export const hoursAgo = (hours: number) => minutesAgo(hours * 60);

export function makeFinding(overrides: Partial<FindingDto> = {}): FindingDto {
  return {
    id: 'finding-1',
    projectKey: 'SEC',
    issueKey: 'SEC-12',
    issueUrl: 'https://example.atlassian.net/browse/SEC-12',
    title: 'Stale Service Account: svc-deploy-prod',
    identity: 'svc-deploy-prod',
    findingType: 'stale',
    severity: 'medium',
    status: { name: 'To Do', category: 'todo' },
    statusCheckedAt: minutesAgo(1),
    occurrenceCount: 1,
    lastSeenAt: minutesAgo(3),
    source: 'ui',
    owner: null,
    createdAt: minutesAgo(3),
    ...overrides,
  };
}

/** `count` distinct tickets, SEC-1 upward, newest first. */
export function makeFindings(count: number): FindingDto[] {
  return Array.from({ length: count }, (_, index) =>
    makeFinding({
      id: `finding-${index + 1}`,
      issueKey: `SEC-${index + 1}`,
      issueUrl: `https://example.atlassian.net/browse/SEC-${index + 1}`,
      title: `Finding number ${index + 1}`,
      identity: `svc-${index + 1}`,
      createdAt: minutesAgo(3 + index * 10),
    }),
  );
}

function listResponse(findings: FindingDto[], overrides: Partial<FindingListResponse> = {}): FindingListResponse {
  return {
    findings,
    total: findings.length,
    page: 1,
    pageSize: 10,
    sort: 'created',
    order: 'desc',
    statusStale: false,
    statusStaleReason: null,
    ...overrides,
  };
}

/** Echoes the requested page and sort back, the way the API does. */
export function listFor(request: Request, findings: FindingDto[], overrides: Partial<FindingListResponse> = {}) {
  const params = new URL(request.url).searchParams;
  return HttpResponse.json(
    listResponse(findings, {
      page: Number(params.get('page') ?? 1),
      sort: (params.get('sort') ?? 'created') as FindingListResponse['sort'],
      order: (params.get('order') ?? 'desc') as FindingListResponse['order'],
      ...overrides,
    }),
  );
}

/** Everything a logged-in user with working connectors needs, except the tickets list. */
export function baseHandlers(options: { connection?: JiraConnectionDto; anthropic?: AnthropicConnectionDto } = {}) {
  return [
    http.get('*/api/auth/me', () => HttpResponse.json(session)),
    http.get('*/api/connectors', () =>
      HttpResponse.json({ jira: options.connection ?? activeConnection, anthropic: options.anthropic ?? activeAnthropic }),
    ),
    http.get('*/api/jira/projects', () => HttpResponse.json({ projects })),
  ];
}

/** A logged-in user with a working Jira connection and a fixed list of tickets in SEC (none by default). */
export function signedInHandlers(options: { connection?: JiraConnectionDto; findings?: FindingDto[] } = {}) {
  return [
    ...baseHandlers(options),
    http.get('*/api/findings', ({ request }) => listFor(request, options.findings ?? [])),
  ];
}
