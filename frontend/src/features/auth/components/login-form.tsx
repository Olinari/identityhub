import { FormErrorAlert } from '@/components/form-error-alert';
import { PendingButton } from '@/components/pending-button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useLoginForm } from '../hooks/use-login-form';

export function LoginForm() {
  const { form, formError, onSubmit, pending } = useLoginForm();
  const { register, formState: { errors } } = form;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormErrorAlert message={formError} />
      <Field label="Email" error={errors.email?.message}>
        {(control) => <Input type="email" autoComplete="email" autoFocus {...control} {...register('email')} />}
      </Field>
      <Field label="Password" error={errors.password?.message}>
        {(control) => <Input type="password" autoComplete="current-password" {...control} {...register('password')} />}
      </Field>
      <PendingButton type="submit" disabled={pending} pending={pending} pendingLabel="Logging in…">
        Log in
      </PendingButton>
    </form>
  );
}
