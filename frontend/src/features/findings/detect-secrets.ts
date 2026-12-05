import { SECRET_PATTERNS } from '@identityhub/contract';

export interface DetectedSecret {
  type: string;
  label: string;
  count: number;
}

/** Each match is set aside before the next pattern runs, as on the server, so a JWT in a Bearer header counts once. */
export function detectSecrets(text: string): DetectedSecret[] {
  const found: DetectedSecret[] = [];
  let rest = text;
  for (const pattern of SECRET_PATTERNS) {
    let count = 0;
    rest = rest.replace(pattern.regex, () => {
      count += 1;
      return ' ';
    });
    if (count > 0) found.push({ type: pattern.type, label: pattern.label, count });
  }
  return found;
}
