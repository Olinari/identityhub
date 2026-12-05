import { FormErrorAlert } from '@/components/form-error-alert';
import { PendingButton } from '@/components/pending-button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useRegisterForm } from '../hooks/use-register-form';

export function RegisterForm() {
  const { form, formError, onSubmit, pending } = useRegisterForm();
  const { register, formState: { errors } } = form;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormErrorAlert message={formError} />
      <Field label="Email" error={errors.email?.message}>
        {(control) => <Input type="email" autoComplete="email" autoFocus {...control} {...register('email')} />}
      </Field>
      <Field label="Password" hint="At least 10 characters." error={errors.password?.message}>
        {(control) => <Input type="password" autoComplete="new-password" {...control} {...register('password')} />}
      </Field>
      <Field
        label="Workspace name"
        hint="Usually your team or company. Your workspace keeps your Jira connection, API keys and findings separate from every other workspace."
        error={errors.workspaceName?.message}
      >
        {(control) => <Input autoComplete="organization" {...control} {...register('workspaceName')} />}
      </Field>
      <PendingButton type="submit" disabled={pending} pending={pending} pendingLabel="Creating account…">
        Create account
      </PendingButton>
    </form>
  );
}
