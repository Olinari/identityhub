import type { ApiKeyDto } from '@identityhub/contract';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useRevokeApiKeyWithToast } from '../hooks/use-revoke-api-key-with-toast';

export function RevokeApiKeyButton({ apiKey }: { apiKey: ApiKeyDto }) {
  const { revoke, pending } = useRevokeApiKeyWithToast(apiKey);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <Button variant="outline" size="sm" disabled={pending} onClick={() => setConfirming(true)}>
        Revoke{' '}
        <span className="sr-only">{apiKey.name}</span>
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Revoke "${apiKey.name}"?`}
        description="Anything that uses this key stops working immediately. This can't be undone; you would have to create a new key."
        cancelLabel="Keep key"
        confirmLabel="Revoke key"
        onConfirm={revoke}
      />
    </>
  );
}
