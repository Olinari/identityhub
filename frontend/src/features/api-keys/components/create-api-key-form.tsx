import { FormProvider } from 'react-hook-form';
import { FormErrorAlert } from '@/components/form-error-alert';
import { PendingButton } from '@/components/pending-button';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { CreateApiKeyFormState } from '../hooks/use-create-api-key-form';
import type { RenderProjectSelect } from './allowed-projects-field';
import { ExpiryField } from './expiry-field';
import { KeyPermissionsFieldset } from './key-permissions-fieldset';
import { ProjectScopeFieldset } from './project-scope-fieldset';

export interface CreateApiKeyFormProps {
  state: CreateApiKeyFormState;
  onCancel: () => void;
  renderProjectSelect: RenderProjectSelect;
}

export function CreateApiKeyForm({ state, onCancel, renderProjectSelect }: CreateApiKeyFormProps) {
  const { form, formError, onSubmit, pending } = state;

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="flex min-w-0 flex-col gap-4">
        <FormErrorAlert message={formError} />
        <Field label="Name" hint="Say what uses it, for example ci-secret-scanner." error={form.formState.errors.name?.message}>
          {(field) => <Input data-autofocus autoComplete="off" {...field} {...form.register('name')} />}
        </Field>
        <ProjectScopeFieldset renderProjectSelect={renderProjectSelect} />
        <KeyPermissionsFieldset />
        <ExpiryField />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
          <PendingButton type="submit" disabled={pending} pending={pending} pendingLabel="Creating…">
            Create key
          </PendingButton>
        </DialogFooter>
      </form>
    </FormProvider>
  );
}
