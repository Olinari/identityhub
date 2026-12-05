import { SECRET_PATTERNS, type SecretPattern } from '@identityhub/contract';

export interface SecretMatch {
  type: string;
  label: string;
  count: number;
}

export interface MaskResult {
  text: string;
  found: SecretMatch[];
}

function maskValue(pattern: SecretPattern, value: string): string {
  if (pattern.keepTail === false) {
    return `[${pattern.label} removed]`;
  }
  // The last four tell a responder which credential leaked without the ticket carrying anything usable.
  return `[${pattern.label} ••••${value.slice(-4)}]`;
}

export function maskSecrets(text: string): MaskResult {
  const found: SecretMatch[] = [];
  let out = text;
  for (const pattern of SECRET_PATTERNS) {
    let count = 0;
    out = out.replace(pattern.regex, (match) => {
      count += 1;
      return maskValue(pattern, match);
    });
    if (count > 0) {
      found.push({ type: pattern.type, label: pattern.label, count });
    }
  }
  return { text: out, found };
}
