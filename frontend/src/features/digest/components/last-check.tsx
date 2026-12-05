import type { DigestSettingsDto } from '@identityhub/contract';
import { Loader2, RefreshCw } from 'lucide-react';
import { FormErrorAlert } from '@/components/form-error-alert';
import { Button } from '@/components/ui/button';
import { apiErrorMessage } from '@/lib/api';
import { useRunDigest } from '../api';
import { LastRun } from './last-run';

export function LastCheck({ settings, ready }: { settings: DigestSettingsDto; ready: boolean }) {
  const run = useRunDigest();
  const runError = run.error ? apiErrorMessage(run.error) : null;

  return (
    <section aria-labelledby="digest-last-check" className="flex flex-col gap-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="digest-last-check" className="text-sm font-medium">
          Last check
        </h3>
        {settings.enabled && ready ? (
          <Button size="sm" variant="outline" onClick={() => run.mutate()} disabled={run.isPending}>
            {run.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
            {run.isPending ? 'Checking…' : 'Check now'}
          </Button>
        ) : null}
      </div>
      <div aria-live="polite">
        {runError ? (
          <FormErrorAlert message={runError} />
        ) : settings.lastRun ? (
          <LastRun run={settings.lastRun} />
        ) : (
          <p className="text-sm text-muted-foreground">
            {settings.enabled ? 'Not checked yet.' : 'Turn the digest on to start checking the blog.'}
          </p>
        )}
      </div>
    </section>
  );
}
