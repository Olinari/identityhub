import type { FindingType } from '@identityhub/contract';
import { sha256Hex } from '../../security/crypto';

export function computeFingerprint(projectKey: string, identity: string, findingType: FindingType): string {
  const normalizedIdentity = identity.trim().toLowerCase().replace(/\s+/g, ' ');
  return sha256Hex([projectKey, normalizedIdentity, findingType].join('\n'));
}
