import type { ApiKeyDto, ApiKeyScope } from '@identityhub/contract';
import { Badge } from '@/components/ui/badge';
import { formatDate, formatDateTime, formatRelativeTime } from '@/lib/format';

const SCOPE_LABELS: Record<ApiKeyScope, string> = {
  'findings:create': 'create tickets',
  'findings:read': 'look up tickets',
};

export function ApiKeyDetails({ apiKey, expired }: { apiKey: ApiKeyDto; expired: boolean }) {
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-1">
        <dt>Projects:</dt>
        <dd className="flex flex-wrap gap-1">
          {apiKey.allowedProjects === null ? (
            <Badge variant="outline">All projects</Badge>
          ) : (
            apiKey.allowedProjects.map((projectKey) => (
              <Badge key={projectKey} variant="outline" className="font-mono">
                {projectKey}
              </Badge>
            ))
          )}
        </dd>
      </div>
      <div className="flex gap-1">
        <dt>Can:</dt>
        <dd>{apiKey.scopes.map((scope) => SCOPE_LABELS[scope]).join(', ')}</dd>
      </div>
      <div className="flex gap-1">
        <dt>Last used:</dt>
        <dd>
          {apiKey.lastUsedAt ? (
            <time dateTime={apiKey.lastUsedAt} title={formatDateTime(apiKey.lastUsedAt)}>
              {formatRelativeTime(apiKey.lastUsedAt)}
            </time>
          ) : (
            'never'
          )}
        </dd>
      </div>
      <div className="flex gap-1">
        <dt>{expired ? 'Expired:' : 'Expires:'}</dt>
        <dd>
          {apiKey.expiresAt ? <time dateTime={apiKey.expiresAt}>{formatDate(apiKey.expiresAt)}</time> : 'never'}
        </dd>
      </div>
      <div className="flex gap-1">
        <dt>Created:</dt>
        <dd>
          <time dateTime={apiKey.createdAt}>{formatDate(apiKey.createdAt)}</time>
        </dd>
      </div>
    </dl>
  );
}
