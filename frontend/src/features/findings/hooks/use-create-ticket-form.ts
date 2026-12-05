import { zodResolver } from '@hookform/resolvers/zod';
import {
  createFindingSchema,
  type CreateFindingResponse,
  type FindingType,
  type PersonDto,
  type Severity,
} from '@identityhub/contract';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { applyServerError } from '@/lib/apply-server-error';
import { useFocusWhen } from '@/lib/use-focus-when';
import { useCreateFinding } from '../api';
import { showOutcomeToast } from '../show-outcome-toast';
import { useIdempotencyKey } from './use-idempotency-key';

interface TicketFormValues {
  title: string;
  description: string;
  identity: string;
  findingType: FindingType;
  severity: Severity;
}

const EMPTY_FORM: TicketFormValues = {
  title: '',
  description: '',
  identity: '',
  findingType: 'other',
  severity: 'medium',
};
const FORM_FIELDS = ['title', 'description', 'identity', 'findingType', 'severity'] as const;

const formSchema = createFindingSchema.omit({ projectKey: true });

export interface UseCreateTicketFormOptions {
  projectKey: string;
  onCreated: (response: CreateFindingResponse) => void;
  onClose: () => void;
}

export function useCreateTicketForm({ projectKey, onCreated, onClose }: UseCreateTicketFormOptions) {
  const create = useCreateFinding();
  const [formError, setFormError] = useState<string | null>(null);
  const errorRef = useFocusWhen<HTMLDivElement>(formError);
  const form = useForm<TicketFormValues>({ resolver: zodResolver(formSchema), defaultValues: EMPTY_FORM });
  const idempotencyKey = useIdempotencyKey(form.watch, projectKey);
  // Outside the form values: the picker holds the person's name, the request sends only their account id.
  const [owner, setOwnerState] = useState<PersonDto | null>(null);
  // People are per project, so another project starts with no owner.
  useEffect(() => setOwnerState(null), [projectKey]);
  const setOwner = (person: PersonDto | null) => {
    setOwnerState(person);
    idempotencyKey.renew();
  };
  const [title, description, identity] = useWatch({ control: form.control, name: ['title', 'description', 'identity'] });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    const input = createFindingSchema.parse({
      projectKey,
      ...values,
      owner: owner ? { accountId: owner.accountId } : undefined,
    });
    create.mutate(
      { input, idempotencyKey: idempotencyKey.take() },
      {
        onSuccess: (response) => {
          idempotencyKey.renew();
          form.reset(EMPTY_FORM);
          setOwnerState(null);
          onClose();
          onCreated(response);
          showOutcomeToast(response);
        },
        onError: (error) => setFormError(applyServerError(error, form.setError, FORM_FIELDS)),
      },
    );
  });

  return {
    form,
    formError,
    errorRef,
    onSubmit,
    pending: create.isPending,
    owner,
    setOwner,
    typedText: `${title}\n${description}\n${identity}`,
  };
}

export type CreateTicketFormState = ReturnType<typeof useCreateTicketForm>;
