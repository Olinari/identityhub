import type { Db } from '../infrastructure/db/database';
import { ApiKeyLookupRepository } from './system/api-key-lookup-repository';
import { DigestScheduleRepository } from './system/digest-schedule-repository';
import { DigestSummaryRepository } from './system/digest-summary-repository';
import { SessionRepository } from './system/session-repository';
import { UserRepository } from './system/user-repository';
import { ApiKeyRepository } from './tenant/api-key-repository';
import { ConnectionRepository } from './tenant/connection-repository';
import { DigestSettingsRepository } from './tenant/digest-settings-repository';
import { FindingRepository } from './tenant/finding-repository';
import type { ForTenant } from './tenant/for-tenant';

export interface Repositories {
  findings: ForTenant<FindingRepository>;
  connections: ForTenant<ConnectionRepository>;
  apiKeys: ForTenant<ApiKeyRepository>;
  digestSettings: ForTenant<DigestSettingsRepository>;
  users: UserRepository;
  sessions: SessionRepository;
  apiKeyLookup: ApiKeyLookupRepository;
  digestSchedule: DigestScheduleRepository;
  digestSummaries: DigestSummaryRepository;
}

/** Tenant repositories are factories, each call bound to one workspace; system ones are shared. */
export function buildRepositories(db: Db): Repositories {
  return {
    findings: (tenantId) => new FindingRepository(db, tenantId),
    connections: (tenantId) => new ConnectionRepository(db, tenantId),
    apiKeys: (tenantId) => new ApiKeyRepository(db, tenantId),
    digestSettings: (tenantId) => new DigestSettingsRepository(db, tenantId),
    users: new UserRepository(db),
    sessions: new SessionRepository(db),
    apiKeyLookup: new ApiKeyLookupRepository(db),
    digestSchedule: new DigestScheduleRepository(db),
    digestSummaries: new DigestSummaryRepository(db),
  };
}
