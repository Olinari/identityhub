import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, type ButtonProps } from './ui/button';

export interface PendingButtonProps extends ButtonProps {
  pending: boolean;
  pendingLabel: ReactNode;
}

export function PendingButton({ pending, pendingLabel, children, ...props }: PendingButtonProps) {
  return (
    <Button {...props}>
      {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {pending ? pendingLabel : children}
    </Button>
  );
}
