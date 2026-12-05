import { Link, useLocation } from 'react-router';
import { AuthLayout } from '@/components/auth-layout';
import { RegisterForm, type LoginRedirectState } from '@/features/auth';
import { useDocumentTitle } from '@/lib/use-document-title';

export default function RegisterPage() {
  useDocumentTitle('Create account');
  const location = useLocation();
  const state = location.state as LoginRedirectState | null;

  return (
    <AuthLayout
      title="Create your account"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={state ? { from: state.from } : null}>
            Log in
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthLayout>
  );
}
