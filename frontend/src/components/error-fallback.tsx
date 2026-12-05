import { CircleAlert, RotateCw } from 'lucide-react';
import { isApiError } from '@/lib/api';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { Button } from './ui/button';

export interface ErrorFallbackProps {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}

export function ErrorFallback({ error, onRetry, title = "Couldn't load this section" }: ErrorFallbackProps) {
  // The session is gone: AuthGate is already sending the user to the login page.
  if (isApiError(error) && error.status === 401) {
    return null;
  }

  const message = isApiError(error) ? error.message : 'Something went wrong while loading this section.';

  return (
    <Alert variant="destructive" role="alert">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>{message}</p>
        {onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCw aria-hidden="true" />
            Try again
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
