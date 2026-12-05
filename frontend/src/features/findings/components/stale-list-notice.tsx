import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatRelativeTime } from '@/lib/format';

export interface StaleListNoticeProps {
  message: string;
  receivedAt: number;
  onRetry: () => void;
}

export function StaleListNotice({ message, receivedAt, onRetry }: StaleListNoticeProps) {
  const age = formatRelativeTime(receivedAt);
  return (
    <div className="px-3 pb-3">
      <Alert variant="warning" role="status">
        <TriangleAlert aria-hidden="true" />
        <AlertDescription className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p>
            {message} Showing the list from {age === 'just now' ? 'a moment ago' : age}.
          </p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
