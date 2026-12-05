import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Browser, PASSWORD, createHarness, dumpDatabase, signUp, type Harness } from '../helpers/harness';

describe('sessions', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await createHarness();
  });
  afterEach(() => h.close());

  it('the session cookie is HttpOnly, stored only as a hash, and dead after logout', async () => {
    const browser = new Browser(h.app);
    const register = await browser.post('/api/auth/register', {
      email: 'alice@example.com',
      password: PASSWORD,
      workspaceName: 'Acme',
    });
    const cookie = register.cookies.find((candidate) => candidate.name === 'ih_session')!;
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
    expect(dumpDatabase(h.db)).not.toContain(cookie.value);
    expect(dumpDatabase(h.db)).not.toContain(PASSWORD);

    browser.session = cookie.value;
    expect((await browser.get('/api/auth/me')).json().user.email).toBe('alice@example.com');
    expect((await browser.post('/api/auth/logout')).statusCode).toBe(204);

    // The same cookie value is replayed, as an attacker holding a stolen copy would.
    const after = await browser.get('/api/auth/me');
    expect(after.statusCode).toBe(401);
    expect(after.json().error.code).toBe('unauthenticated');
  });

  it('logs in with the right password, and gives one answer for a wrong password or an unknown email', async () => {
    await signUp(h, 'alice@example.com');
    const browser = new Browser(h.app);

    for (const attempt of [
      { email: 'alice@example.com', password: `${PASSWORD}-wrong` },
      { email: 'nobody@example.com', password: PASSWORD },
    ]) {
      const refused = await browser.post('/api/auth/login', attempt);
      expect(refused.statusCode).toBe(401);
      expect(refused.json().error).toEqual({ code: 'invalid_credentials', message: 'Email or password is incorrect.' });
    }

    const login = await browser.post('/api/auth/login', { email: 'alice@example.com', password: PASSWORD });
    expect(login.statusCode).toBe(200);
    browser.session = login.cookies.find((candidate) => candidate.name === 'ih_session')!.value;
    expect((await browser.get('/api/auth/me')).json().user.email).toBe('alice@example.com');
  });

  it('refuses a state-changing request from another origin, even with a valid cookie', async () => {
    const alice = await signUp(h, 'alice@example.com');
    const response = await alice.post(
      '/api/api-keys',
      { name: 'evil', allowedProjects: '*' },
      { origin: 'https://evil.example' },
    );
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe('forbidden_origin');
    expect((await alice.get('/api/api-keys')).json().apiKeys).toHaveLength(0);
  });
});

describe('registration', () => {
  let h: Harness;
  beforeEach(async () => {
    h = await createHarness();
  });
  afterEach(() => h.close());

  const register = (body: object) => new Browser(h.app).post('/api/auth/register', { password: PASSWORD, ...body });
  const fieldErrors = (response: { json(): any }) =>
    Object.fromEntries(response.json().error.details.map((d: { field: string; message: string }) => [d.field, d.message]));

  it('needs a workspace name', async () => {
    for (const workspaceName of [undefined, '', '   ']) {
      const response = await register({ email: 'alice@example.com', workspaceName });
      expect(response.statusCode).toBe(400);
      expect(fieldErrors(response)).toEqual({ workspaceName: 'Workspace name is required' });
    }
  });

  it('refuses an email that has an account, or a workspace name in use, ignoring case', async () => {
    expect((await register({ email: 'alice@example.com', workspaceName: 'Acme' })).statusCode).toBe(201);

    const response = await register({ email: 'ALICE@example.com', workspaceName: ' acme ' });

    expect(response.statusCode).toBe(400);
    expect(fieldErrors(response)).toEqual({
      email: 'An account with this email already exists.',
      workspaceName: 'A workspace with this name already exists.',
    });
  });

  it('two sign-ups with the same email at once: one account, and the other gets the same answer', async () => {
    const responses = await Promise.all([
      register({ email: 'alice@example.com', workspaceName: 'Acme' }),
      register({ email: 'alice@example.com', workspaceName: 'Globex' }),
    ]);

    expect(responses.map((response) => response.statusCode).sort()).toEqual([201, 400]);
    const refused = responses.find((response) => response.statusCode === 400)!;
    expect(fieldErrors(refused)).toEqual({ email: 'An account with this email already exists.' });
    expect(h.db.prepare('SELECT count(*) AS n FROM tenants').get()).toEqual({ n: 1 });
  });
});
