import type { ConnectorProvider } from '@identityhub/contract';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useDisconnectWithToast } from '../hooks/use-disconnect-with-toast';

export interface DisconnectButtonProps {
  provider: ConnectorProvider;
  name: string;
  description: string;
}

export function DisconnectButton({ provider, name, description }: DisconnectButtonProps) {
  const { disconnect, pending } = useDisconnectWithToast(provider, name);
  const [confirming, setConfirming] = useState(false);

  return (
    <>
      <Button variant="outline" size="sm" className="self-start" disabled={pending} onClick={() => setConfirming(true)}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        Disconnect
      </Button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Disconnect ${name}?`}
        description={description}
        cancelLabel="Keep connected"
        confirmLabel="Disconnect"
        onConfirm={disconnect}
      />
    </>
  );
}
