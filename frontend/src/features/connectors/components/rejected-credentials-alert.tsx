import { TriangleAlert } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export function RejectedCredentialsAlert({ name, hint }: { name: string; hint: string }) {
  return (
    <Alert variant="warning" role="alert">
      <TriangleAlert aria-hidden="true" />
      <AlertTitle>{name} rejected the saved credentials</AlertTitle>
      <AlertDescription>{hint}</AlertDescription>
    </Alert>
  );
}
