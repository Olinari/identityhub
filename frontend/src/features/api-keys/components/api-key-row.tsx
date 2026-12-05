import type { ApiKeyDto } from '@identityhub/contract';
import { cn } from '@/lib/cn';
import { getApiKeyStatus } from '../api-key-status';
import { ApiKeyDetails } from './api-key-details';
import { ApiKeyStatusBadge } from './api-key-status-badge';
import { RevokeApiKeyButton } from './revoke-api-key-button';

export function ApiKeyRow({ apiKey }: { apiKey: ApiKeyDto }) {
  const status = getApiKeyStatus(apiKey);
  const usable = status === 'active' || status === 'stale';

  return (
    <li className={cn('flex flex-wrap items-start justify-between gap-3 py-3', !usable && 'opacity-70')}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{apiKey.name}</span>
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{apiKey.prefix}…</code>
          <ApiKeyStatusBadge status={status} />
        </div>
        <ApiKeyDetails apiKey={apiKey} expired={status === 'expired'} />
      </div>
      {apiKey.revokedAt ? null : <RevokeApiKeyButton apiKey={apiKey} />}
    </li>
  );
}
