import { toast } from 'sonner';
import { useLogout } from '@/features/auth';
import { apiErrorMessage } from '@/lib/api';

export function useLogoutWithToast() {
  const logout = useLogout();

  function logoutWithToast() {
    logout.mutate(undefined, {
      onError: (error) => toast.error(apiErrorMessage(error, "Couldn't log out. Try again.")),
    });
  }

  return { logout: logoutWithToast, pending: logout.isPending };
}
