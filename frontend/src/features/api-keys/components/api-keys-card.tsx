import { AsyncBoundary } from '@/components/async-boundary';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiKeyList } from './api-key-list';
import { ApiKeyListSkeleton } from './api-key-list-skeleton';
import { CreateApiKeyDialog, type CreateApiKeyDialogProps } from './create-api-key-dialog';

export type ApiKeysCardProps = CreateApiKeyDialogProps;

export function ApiKeysCard({ renderProjectSelect }: ApiKeysCardProps) {
  return (
    <Card aria-labelledby="api-keys-title">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle id="api-keys-title">API keys</CardTitle>
          <CardDescription>
            For scanners and pipelines that report findings through <code className="text-xs">POST /api/v1/findings</code>.
          </CardDescription>
        </div>
        <CreateApiKeyDialog renderProjectSelect={renderProjectSelect} />
      </CardHeader>
      <CardContent>
        {/* The list loads and fails on its own, so the create button stays usable. */}
        <AsyncBoundary fallback={<ApiKeyListSkeleton />} errorTitle="Couldn't load API keys">
          <ApiKeyList />
        </AsyncBoundary>
      </CardContent>
    </Card>
  );
}
