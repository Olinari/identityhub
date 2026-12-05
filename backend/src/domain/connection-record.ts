import type { ConnectorProvider } from '@identityhub/contract';

export interface ConnectionRecord {
  tenantId: string;
  provider: ConnectorProvider;
  settings: unknown;
  secretEnc: string;
  status: 'active' | 'invalid';
  verifiedAt: string;
}
