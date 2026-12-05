import type { SessionDto } from '@identityhub/contract';
import { Loader2, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLogoutWithToast } from './use-logout-with-toast';

export function AccountControls({ session }: { session: SessionDto }) {
  const { logout, pending } = useLogoutWithToast();

  return (
    <div className="ml-auto flex items-center gap-3">
      <div className="hidden text-right leading-tight sm:block">
        <p className="text-sm">{session.user.email}</p>
        <p className="text-xs text-muted-foreground">{session.tenant.name}</p>
      </div>
      <Button variant="outline" size="sm" onClick={logout} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <LogOut aria-hidden="true" />}
        <span className="sr-only sm:not-sr-only">Log out</span>
      </Button>
    </div>
  );
}
