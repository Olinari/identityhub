import type { ConnectorProvider } from '@identityhub/contract';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/lib/api';
import { useDisconnect } from '../api';

export function useDisconnectWithToast(provider: ConnectorProvider, name: string) {
  const disconnect = useDisconnect(provider);

  function disconnectWithToast() {
    disconnect.mutate(undefined, {
      onSuccess: () => toast.success(`${name} disconnected`),
      onError: (error) => toast.error(apiErrorMessage(error, `Couldn't disconnect ${name}. Try again.`)),
    });
  }

  return { disconnect: disconnectWithToast, pending: disconnect.isPending };
}
