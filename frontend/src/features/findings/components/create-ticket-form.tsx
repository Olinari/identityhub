import { FINDING_TYPE_LABELS, FINDING_TYPES, SEVERITIES, SEVERITY_LABELS } from '@identityhub/contract';
import { FormSelect } from '@/components/form-select';
import { PendingButton } from '@/components/pending-button';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { OwnerField } from '../owner-field';
import type { CreateTicketFormState } from '../hooks/use-create-ticket-form';
import { SecretWarning } from './secret-warning';
import { TicketNotCreatedAlert } from './ticket-not-created-alert';

export interface CreateTicketFormProps {
  state: CreateTicketFormState;
  ownerField: OwnerField;
  onCancel: () => void;
}

export function CreateTicketForm({ state, ownerField, onCancel }: CreateTicketFormProps) {
  const { form, formError, errorRef, onSubmit, pending, typedText, owner, setOwner } = state;
  const { register, control, formState: { errors } } = form;

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={pending}>
      <fieldset disabled={pending} className="flex min-w-0 flex-col gap-4">
        <Field label="Title" error={errors.title?.message}>
          {(field) => (
            <Input
              data-autofocus
              placeholder="Stale Service Account: svc-deploy-prod"
              autoComplete="off"
              {...field}
              {...register('title')}
            />
          )}
        </Field>
        <Field label="Description" error={errors.description?.message}>
          {(field) => (
            <Textarea
              rows={5}
              placeholder="What was found, where, and what should happen next."
              {...field}
              {...register('description')}
            />
          )}
        </Field>
        <Field
          label="Identity"
          note="optional"
          hint="The account or key this is about. Repeat reports for the same identity update one ticket instead of opening another."
          error={errors.identity?.message}
        >
          {(field) => (
            <Input placeholder="svc-deploy-prod" autoComplete="off" spellCheck={false} {...field} {...register('identity')} />
          )}
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Finding type" error={errors.findingType?.message}>
            {(field) => (
              <FormSelect
                control={control}
                name="findingType"
                field={field}
                options={FINDING_TYPES}
                labels={FINDING_TYPE_LABELS}
                disabled={pending}
              />
            )}
          </Field>
          <Field label="Severity" error={errors.severity?.message}>
            {(field) => (
              <FormSelect
                control={control}
                name="severity"
                field={field}
                options={SEVERITIES}
                labels={SEVERITY_LABELS}
                disabled={pending}
              />
            )}
          </Field>
        </div>
        {ownerField({ value: owner, onChange: setOwner, disabled: pending })}
        <SecretWarning text={typedText} />
        {formError ? <TicketNotCreatedAlert ref={errorRef} message={formError} /> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <PendingButton type="submit" pending={pending} pendingLabel="Creating ticket…">
            Create ticket
          </PendingButton>
        </DialogFooter>
      </fieldset>
    </form>
  );
}
