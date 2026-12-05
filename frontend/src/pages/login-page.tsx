import { Clock } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { AuthLayout } from '@/components/auth-layout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { LoginForm, type LoginRedirectState } from '@/features/auth';
import { useDocumentTitle } from '@/lib/use-document-title';

export default function LoginPage() {
  useDocumentTitle('Log in');
  const location = useLocation();
  const state = location.state as LoginRedirectState | null;

  return (
    <AuthLayout
      title="Log in"
      footer={
        <>
          New to IdentityHub?{' '}
          <Link to="/register" state={state}>
            Create an account
          </Link>
        </>
      }
    >
      {state?.expired ? (
        <Alert variant="warning" role="status">
          <Clock aria-hidden="true" />
          <AlertDescription>Your session expired. Log in again to continue where you left off.</AlertDescription>
        </Alert>
      ) : null}
      <LoginForm />
    </AuthLayout>
  );
}
