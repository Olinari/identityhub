export interface Config {
  port: number;
  appOrigin: string;
  databasePath: string;
  encryptionKey: Buffer;
  cookieSecure: boolean;
  session: {
    absoluteTtlMs: number;
    idleTtlMs: number;
  };
  passwordHashCost: number;
  jiraTimeoutMs: number;
  rateLimit: {
    loginPerMinute: number;
    apiKeyPerMinute: number;
  };
  repeatCommentIntervalMs: number;
  digest: {
    blogUrl: string;
    model: string;
    intervalMs: number;
    runsPerMinute: number;
  };
  logLevel: string;
}

const HOUR = 60 * 60 * 1000;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawKey = env.ENCRYPTION_KEY ?? '';
  const encryptionKey = Buffer.from(rawKey, 'base64');
  if (encryptionKey.length !== 32) {
    throw new Error(
      'ENCRYPTION_KEY must be 32 random bytes, base64 encoded. Run `npm run bootstrap` to generate a .env with one.',
    );
  }
  const production = env.NODE_ENV === 'production';
  return {
    port: Number(env.PORT ?? 3001),
    appOrigin: env.APP_ORIGIN ?? 'http://localhost:5173',
    databasePath: env.DATABASE_PATH ?? './data/identityhub.db',
    encryptionKey,
    cookieSecure: production,
    session: { absoluteTtlMs: 7 * 24 * HOUR, idleTtlMs: 24 * HOUR },
    passwordHashCost: 2 ** 17,
    jiraTimeoutMs: 10_000,
    rateLimit: { loginPerMinute: 10, apiKeyPerMinute: 60 },
    repeatCommentIntervalMs: 24 * HOUR,
    digest: {
      blogUrl: env.BLOG_URL ?? 'https://www.oasis.security/blog',
      model: env.DIGEST_MODEL ?? 'claude-opus-5-5',
      intervalMs: digestIntervalHours(env.DIGEST_INTERVAL_HOURS) * HOUR,
      runsPerMinute: 5,
    },
    logLevel: env.LOG_LEVEL ?? 'info',
  };
}

/** Checked at startup: Node runs a timer with a NaN or 32-bit-overflowing delay every millisecond. */
function digestIntervalHours(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return 6;
  const hours = Number(raw);
  if (!Number.isInteger(hours) || hours < 0 || hours > 168) {
    throw new Error(
      `DIGEST_INTERVAL_HOURS must be a whole number of hours from 1 to 168, or 0 to turn the schedule off. Got "${raw}".`,
    );
  }
  return hours;
}
