import type { CreateApiKeyResponse } from '@identityhub/contract';
import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { CopyButton } from '@/components/ui/copy-button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

function curlExample(secret: string, projectKey: string): string {
  const body = JSON.stringify({
    projectKey,
    title: 'Stale Service Account: svc-deploy-prod',
    description: 'No activity for 120 days. Owner team: platform.',
    identity: 'svc-deploy-prod',
    findingType: 'stale',
  });
  return [
    `curl -X POST ${window.location.origin}/api/v1/findings \\`,
    `  -H "Authorization: Bearer ${secret}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '${body}'`,
  ].join('\n');
}

export function NewKeyReveal({ created }: { created: CreateApiKeyResponse }) {
  const exampleProject = created.apiKey.allowedProjects?.[0] ?? 'SEC';
  const example = curlExample(created.secret, exampleProject);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Alert variant="warning" role="status">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>Copy this key now. You won't see it again.</AlertTitle>
        <AlertDescription>
          IdentityHub stores only a fingerprint of the key, so it can't be shown later. If you lose it, revoke it
          and create a new one.
        </AlertDescription>
      </Alert>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="new-api-key">API key "{created.apiKey.name}"</Label>
        <div className="flex gap-2">
          <Input
            id="new-api-key"
            readOnly
            value={created.secret}
            className="font-mono text-xs"
            onFocus={(event) => event.currentTarget.select()}
          />
          <CopyButton value={created.secret} label="Copy key" size="default" />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-medium">Try it</p>
          <CopyButton value={example} label="Copy command" />
        </div>
        <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
          <code>{example}</code>
        </pre>
      </div>
    </div>
  );
}
