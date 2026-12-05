import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config';

const HOUR = 60 * 60 * 1000;
const env = (extra: Record<string, string> = {}) => ({ ENCRYPTION_KEY: randomBytes(32).toString('base64'), ...extra });

describe('the digest interval', () => {
  it('is 6 hours unless set, and 0 turns the schedule off', () => {
    expect(loadConfig(env()).digest.intervalMs).toBe(6 * HOUR);
    expect(loadConfig(env({ DIGEST_INTERVAL_HOURS: '24' })).digest.intervalMs).toBe(24 * HOUR);
    expect(loadConfig(env({ DIGEST_INTERVAL_HOURS: '0' })).digest.intervalMs).toBe(0);
  });

  // Otherwise NaN, a fraction or a 32-bit overflow reaches setInterval, which then runs every millisecond.
  it.each(['6h', 'abc', '-1', '0.25', '720'])('refuses %s at startup', (value) => {
    expect(() => loadConfig(env({ DIGEST_INTERVAL_HOURS: value }))).toThrow(/DIGEST_INTERVAL_HOURS must be/);
  });
});
