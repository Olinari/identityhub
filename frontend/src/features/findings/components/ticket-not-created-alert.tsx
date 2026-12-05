import { CircleAlert } from 'lucide-react';
import type { Ref } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export function TicketNotCreatedAlert({ ref, message }: { ref: Ref<HTMLDivElement>; message: string }) {
  return (
    <div ref={ref} tabIndex={-1} className="rounded-md outline-offset-4">
      <Alert variant="destructive" role="alert">
        <CircleAlert aria-hidden="true" />
        <AlertTitle>The ticket wasn't created</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
    </div>
  );
}
