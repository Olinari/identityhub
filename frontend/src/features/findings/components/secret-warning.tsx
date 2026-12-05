import { ShieldAlert } from 'lucide-react';
import { useDeferredValue, useMemo } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { detectSecrets } from '../detect-secrets';

function listLabels(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

/** Uses the server's own masking patterns, so what is announced here is what will be masked. */
export function SecretWarning({ text }: { text: string }) {
  const deferredText = useDeferredValue(text);
  const found = useMemo(() => detectSecrets(deferredText), [deferredText]);

  return (
    // Always mounted, so the warning is announced when it appears.
    <div aria-live="polite">
      {found.length > 0 ? (
        <Alert variant="warning">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>
            This looks like it contains {found.length === 1 ? 'a secret' : 'secrets'}:{' '}
            {listLabels(found.map((match) => match.label))}
          </AlertTitle>
          <AlertDescription>
            It will be masked before the ticket is sent to Jira, keeping only the last four characters. Masking
            only recognizes common secret formats, so check that nothing else sensitive is in the text.
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
