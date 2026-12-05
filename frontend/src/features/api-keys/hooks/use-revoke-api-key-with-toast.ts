import type { ApiKeyDto } from '@identityhub/contract';
import { toast } from 'sonner';
import { apiErrorMessage } from '@/lib/api';
import { useRevokeApiKey } from '../api';

export function useRevokeApiKeyWithToast(apiKey: ApiKeyDto) {
  const revoke = useRevokeApiKey();

  function revokeWithToast() {
    revoke.mutate(apiKey.id, {
      onSuccess: () => toast.success(`Revoked "${apiKey.name}"`),
      onError: (error) => toast.error(apiErrorMessage(error, "Couldn't revoke the key. Try again.")),
    });
  }

  return { revoke: revokeWithToast, pending: revoke.isPending };
}
