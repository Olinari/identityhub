import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export function StatusesStaleAlert({ reason }: { reason: string | null }) {
  return (
    <div className="px-3 pb-3">
      <Alert variant="warning" role="status">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>Statuses may be out of date</AlertTitle>
        <AlertDescription>
          {reason ?? "Jira couldn't be asked for the current statuses."} The tickets themselves
          are listed correctly.
        </AlertDescription>
      </Alert>
    </div>
  );
}
