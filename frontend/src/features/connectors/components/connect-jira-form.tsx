import { FormErrorAlert } from '@/components/form-error-alert';
import { PendingButton } from '@/components/pending-button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useConnectJiraForm } from '../hooks/use-connect-jira-form';
import { CredentialStorageNote } from './credential-storage-note';

export interface ConnectJiraFormProps {
  /** Prefilled when reconnecting, so only the token has to be entered again. */
  defaults?: { siteUrl: string; email: string };
  submitLabel?: string;
}

const TOKEN_PAGE = 'https://id.atlassian.com/manage-profile/security/api-tokens';

export function ConnectJiraForm({ defaults, submitLabel = 'Connect Jira' }: ConnectJiraFormProps) {
  const { form, formError, onSubmit, pending } = useConnectJiraForm(defaults);
  const { register, formState: { errors } } = form;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormErrorAlert message={formError} />
      <Field
        label="Jira site"
        hint="Your Jira Cloud address, for example your-team.atlassian.net."
        error={errors.siteUrl?.message}
      >
        {(control) => (
          <Input placeholder="your-team.atlassian.net" autoComplete="off" spellCheck={false} {...control} {...register('siteUrl')} />
        )}
      </Field>
      <Field label="Atlassian account email" error={errors.email?.message}>
        {(control) => <Input type="email" autoComplete="off" {...control} {...register('email')} />}
      </Field>
      <Field
        label="API token"
        hint={
          <>
            Create one in your{' '}
            <a href={TOKEN_PAGE} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Atlassian account security settings{' '}
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            . We check it with Jira before saving.
          </>
        }
        error={errors.apiToken?.message}
      >
        {(control) => (
          <Input type="password" autoComplete="off" spellCheck={false} {...control} {...register('apiToken')} />
        )}
      </Field>
      <CredentialStorageNote>
        The token is stored encrypted, stays on the server, and is never shown again, not even to you.
      </CredentialStorageNote>
      <PendingButton type="submit" disabled={pending} pending={pending} pendingLabel="Checking with Jira…" className="self-start">
        {submitLabel}
      </PendingButton>
    </form>
  );
}
