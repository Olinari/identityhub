/**
 * One list for the backend's masking and the frontend's warning, so they agree. Only formats with a
 * recognizable shape: a plain password has none, so masking is a safety net, not a guarantee.
 */

export interface SecretPattern {
  /** Stable machine name, returned in API responses. */
  type: string;
  label: string;
  regex: RegExp;
  /** false: the mask shows no part of the value (multi-line keys). */
  keepTail?: boolean;
}

// Order matters: specific formats first, so a JWT in a Bearer header is reported as a JWT.
export const SECRET_PATTERNS: readonly SecretPattern[] = [
  {
    type: 'private_key',
    label: 'private key',
    regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
    keepTail: false,
  },
  {
    type: 'aws_access_key_id',
    label: 'AWS access key',
    regex: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  },
  {
    type: 'github_token',
    label: 'GitHub token',
    regex: /\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{22,255})\b/g,
  },
  {
    type: 'slack_token',
    label: 'Slack token',
    regex: /\bxox[abeprs]-[A-Za-z0-9-]{10,}[A-Za-z0-9]/g,
  },
  {
    type: 'atlassian_api_token',
    label: 'Atlassian API token',
    regex: /\bATATT3[A-Za-z0-9_\-=]{20,}/g,
  },
  {
    type: 'google_api_key',
    label: 'Google API key',
    regex: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/g,
  },
  {
    type: 'stripe_live_key',
    label: 'Stripe live key',
    regex: /\b(?:sk|rk)_live_[0-9A-Za-z]{16,}\b/g,
  },
  {
    type: 'identityhub_api_key',
    label: 'IdentityHub API key',
    regex: /\bihk_[a-f0-9]{8}_[A-Za-z0-9_-]{20,}/g,
  },
  {
    type: 'jwt',
    label: 'JWT',
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  },
  {
    type: 'bearer_token',
    label: 'bearer token',
    regex: /\bBearer\s+[A-Za-z0-9._~+/-]{20,}=*/g,
  },
];
