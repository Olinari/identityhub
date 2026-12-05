import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { CreateApiKeyInput } from '@identityhub/contract';
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from 'undici';
import { buildApp } from '../../src/app';
import type { Config } from '../../src/config';
import { openDatabase, type Db } from '../../src/infrastructure/db/database';
import type { Clock } from '../../src/infrastructure/clock';
import { ANTHROPIC_KEY, FakeAnthropic } from './fake-anthropic';
import { FakeBlog } from './fake-blog';
import { FakeJira, JIRA_EMAIL, JIRA_SITE, JIRA_TOKEN } from './fake-jira';

const HOUR = 60 * 60 * 1000;
export const APP_ORIGIN = 'http://localhost:5173';
export const PASSWORD = 'correct horse battery staple';

export class TestClock implements Clock {
  private current = new Date('2026-06-01T09:00:00.000Z');
  now(): Date {
    return new Date(this.current);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
  /** Waiting takes no real time: the clock just moves on. */
  async sleep(ms: number): Promise<void> {
    this.advance(ms);
  }
}

export interface Harness {
  app: FastifyInstance;
  db: Db;
  jira: FakeJira;
  blog: FakeBlog;
  anthropic: FakeAnthropic;
  clock: TestClock;
  config: Config;
  close(): Promise<void>;
}

/** The real app on a fresh in-memory database; only Jira, the blog and Anthropic (at the network) and the clock are fakes. */
export async function createHarness(overrides: Partial<Config> = {}): Promise<Harness> {
  // The SDK would send to this instead of api.anthropic.com, which the fake answers for.
  delete process.env.ANTHROPIC_BASE_URL;
  const config: Config = {
    port: 0,
    appOrigin: APP_ORIGIN,
    databasePath: ':memory:',
    encryptionKey: randomBytes(32),
    cookieSecure: false,
    session: { absoluteTtlMs: 7 * 24 * HOUR, idleTtlMs: 24 * HOUR },
    passwordHashCost: 2 ** 10,
    jiraTimeoutMs: 5_000,
    rateLimit: { loginPerMinute: 10, apiKeyPerMinute: 60 },
    repeatCommentIntervalMs: 24 * HOUR,
    // No schedule in tests: they run the digest themselves, with no timers.
    digest: { blogUrl: 'https://blog.example/blog', model: 'test-model', intervalMs: 0, runsPerMinute: 5 },
    logLevel: 'silent',
    ...overrides,
  };
  const db = openDatabase(':memory:');
  const clock = new TestClock();
  // Faked at the network, so the app is built exactly as in production.
  const network = new MockAgent();
  network.disableNetConnect();
  const jira = new FakeJira(network);
  const blog = new FakeBlog(network);
  const anthropic = new FakeAnthropic(network);
  const realDispatcher = getGlobalDispatcher();
  setGlobalDispatcher(network);
  const app = await buildApp({ config, db, clock });
  await app.ready();
  return {
    app,
    db,
    jira,
    blog,
    anthropic,
    clock,
    config,
    close: async () => {
      await app.close();
      setGlobalDispatcher(realDispatcher);
      await network.close();
      db.close();
    },
  };
}

type Headers = Record<string, string>;

export class Browser {
  constructor(
    private readonly app: FastifyInstance,
    public session?: string,
  ) {}

  get(url: string, headers: Headers = {}) {
    return this.send('GET', url, undefined, headers);
  }
  post(url: string, body?: unknown, headers: Headers = {}) {
    return this.send('POST', url, body, headers);
  }
  put(url: string, body?: unknown, headers: Headers = {}) {
    return this.send('PUT', url, body, headers);
  }
  delete(url: string, headers: Headers = {}) {
    return this.send('DELETE', url, undefined, headers);
  }

  private send(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body: unknown, headers: Headers) {
    return this.app.inject({
      method,
      url,
      payload: body as object | undefined,
      // A real browser always sends Origin on these requests.
      headers: { origin: APP_ORIGIN, ...headers },
      cookies: this.session ? { ih_session: this.session } : undefined,
    });
  }
}

/** The new tenant is named after the email. */
export async function signUp(harness: Harness, email: string): Promise<Browser> {
  const browser = new Browser(harness.app);
  const response = await browser.post('/api/auth/register', { email, password: PASSWORD, workspaceName: email });
  if (response.statusCode !== 201) throw new Error(`register failed: ${response.body}`);
  browser.session = response.cookies.find((cookie) => cookie.name === 'ih_session')!.value;
  return browser;
}

export async function connectJira(browser: Browser): Promise<void> {
  const response = await browser.put('/api/connectors/jira', {
    siteUrl: JIRA_SITE,
    email: JIRA_EMAIL,
    apiToken: JIRA_TOKEN,
  });
  if (response.statusCode !== 200) throw new Error(`connect failed: ${response.body}`);
}

export async function signUpWithJira(harness: Harness, email: string): Promise<Browser> {
  const browser = await signUp(harness, email);
  await connectJira(browser);
  return browser;
}

export async function connectAnthropic(browser: Browser, apiKey = ANTHROPIC_KEY): Promise<void> {
  const response = await browser.put('/api/connectors/anthropic', { apiKey });
  if (response.statusCode !== 200) throw new Error(`connect failed: ${response.body}`);
}

export async function signUpWithConnectors(harness: Harness, email: string): Promise<Browser> {
  const browser = await signUpWithJira(harness, email);
  await connectAnthropic(browser);
  return browser;
}

export async function createApiKey(
  browser: Browser,
  input: Partial<CreateApiKeyInput> = {},
): Promise<{ id: string; secret: string }> {
  const response = await browser.post('/api/api-keys', { name: 'ci-scanner', allowedProjects: ['SEC'], ...input });
  if (response.statusCode !== 201) throw new Error(`create key failed: ${response.body}`);
  const body = response.json();
  return { id: body.apiKey.id, secret: body.secret };
}

/** The way a scanner calls: API key, no cookie, no Origin. */
export function reportFinding(harness: Harness, apiKey: string | undefined, body: unknown, headers: Headers = {}) {
  return harness.app.inject({
    method: 'POST',
    url: '/api/v1/findings',
    payload: body as object,
    headers: { ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}), ...headers },
  });
}

export const sampleFinding = {
  projectKey: 'SEC',
  title: 'Stale Service Account: svc-deploy-prod',
  description: 'No activity for 180 days.\nOwner has left the company.',
  identity: 'svc-deploy-prod',
  findingType: 'stale',
} as const;

/** For "this value appears nowhere in the database" assertions. */
export function dumpDatabase(db: Db): string {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => String(row.name));
  return tables.map((table) => JSON.stringify(db.prepare(`SELECT * FROM ${table}`).all())).join('\n');
}
