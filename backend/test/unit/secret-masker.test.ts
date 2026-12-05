import { describe, expect, it } from 'vitest';
import { maskSecrets } from '../../src/security/secret-masker';

// Fake values in real formats. Assembled from parts so secret scanners do not flag this file.
const join = (...parts: string[]) => parts.join('');
const samples: [type: string, value: string, masked: string][] = [
  ['aws_access_key_id', 'AKIAIOSFODNN7EXAMPLE', '[AWS access key ••••MPLE]'],
  ['aws_access_key_id', 'ASIAY34FZKBOKMUTVV7A', '[AWS access key ••••VV7A]'],
  ['github_token', join('ghp_', 'aBcDeFgHiJkLmNoPqRsTuVwXyZ0123456789'), '[GitHub token ••••6789]'],
  ['github_token', join('github_pat_', '11ABCDEFG0abcdefghij_KLMNOPQRSTUVWXYZ0123456789abcd'), '[GitHub token ••••abcd]'],
  ['slack_token', join('xoxb-', '123456789012-1234567890123-AbCdEfGhIjKlMnOpQrStUvWx'), '[Slack token ••••UvWx]'],
  ['atlassian_api_token', join('ATATT3x', 'FfGF0T4JNjHc1VqYwZ8mPq2rS5tU7vW9xY=A1B2C3D4'), '[Atlassian API token ••••C3D4]'],
  ['google_api_key', join('AIza', 'SyA1bC2dE3fG4hI5jK6lM7nO8pQ9rS0tU1v'), '[Google API key ••••tU1v]'],
  ['stripe_live_key', join('sk_live_', '51H8xYzAbCdEfGhIjKlMnOpQr'), '[Stripe live key ••••OpQr]'],
  ['identityhub_api_key', join('ihk_0123abcd_', 'A'.repeat(39), 'wxyz'), '[IdentityHub API key ••••wxyz]'],
  [
    'private_key',
    ['-----BEGIN RSA PRIVATE KEY-----', 'MIIEowIBAAKCAQEA', 'abc123', '-----END RSA PRIVATE KEY-----'].join('\n'),
    '[private key removed]',
  ],
  [
    'jwt',
    join('eyJhbGciOiJIUzI1NiJ9', '.', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', '.', 'dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'),
    '[JWT ••••sR8U]',
  ],
];

describe('maskSecrets', () => {
  it.each(samples)('masks %s', (type, value, masked) => {
    const result = maskSecrets(`before ${value} after`);
    expect(result.text).toBe(`before ${masked} after`);
    expect(result.found).toEqual([expect.objectContaining({ type, count: 1 })]);
  });

  it.each([
    'Service account svc-deploy-prod has been inactive for 180 days.',
    'AKIA is the prefix AWS uses for long-term access keys.',
    'arn:aws:iam::123456789012:role/deploy-role',
  ])('leaves ordinary text alone: %s', (text) => {
    expect(maskSecrets(text)).toEqual({ text, found: [] });
  });
});
