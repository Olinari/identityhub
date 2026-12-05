import type { DigestRunDto } from '@identityhub/contract';

export interface DigestSettingsRecord {
  tenantId: string;
  enabled: boolean;
  projectKey: string | null;
  lastRun: DigestRunDto | null;
}
