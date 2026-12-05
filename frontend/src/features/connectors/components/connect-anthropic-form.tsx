import { FormErrorAlert } from '@/components/form-error-alert';
import { PendingButton } from '@/components/pending-button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useConnectAnthropicForm } from '../hooks/use-connect-anthropic-form';
import { CredentialStorageNote } from './credential-storage-note';

const KEYS_PAGE = 'https://console.anthropic.com/settings/keys';

export function ConnectAnthropicForm({ submitLabel = 'Connect Anthropic' }: { submitLabel?: string }) {
  const { form, formError, onSubmit, pending } = useConnectAnthropicForm();
  const { register, formState: { errors } } = form;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormErrorAlert message={formError} />
      <Field
        label="API key"
        hint={
          <>
            Create one in the{' '}
            <a href={KEYS_PAGE} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              Anthropic Console<span className="sr-only"> (opens in a new tab)</span>
            </a>
            . We check it with Anthropic before saving. Summaries are billed to the key's account.
          </>
        }
        error={errors.apiKey?.message}
      >
        {(control) => (
          <Input
            type="password"
            placeholder="sk-ant-…"
            autoComplete="off"
            spellCheck={false}
            {...control}
            {...register('apiKey')}
          />
        )}
      </Field>
      <CredentialStorageNote>
        We store your key encrypted and never show it again. You'll only see its last 4 characters, so you can tell which key is connected.
      </CredentialStorageNote>
      <PendingButton type="submit" disabled={pending} pending={pending} pendingLabel="Checking with Anthropic…" className="self-start">
        {submitLabel}
      </PendingButton>
    </form>
  );
}
