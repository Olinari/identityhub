import { createApiKeySchema, type CreateApiKeyResponse } from '@identityhub/contract';
import { useState } from 'react';
import { useForm, type UseFormSetError } from 'react-hook-form';
import type { ZodIssue } from 'zod';
import { GENERIC_ERROR_MESSAGE, isApiError } from '@/lib/api';
import { useCreateApiKey } from '../api';

export type Expiry = '30' | '90' | '365' | 'never';

export interface ApiKeyFormValues {
  name: string;
  /** "selected" by default: giving a key every project is a deliberate choice. */
  scope: 'selected' | 'all';
  projects: string[];
  expiry: Expiry;
  canCreate: boolean;
  /** Off by default: a key only reads tickets back when asked to. */
  canRead: boolean;
}

const DEFAULTS: ApiKeyFormValues = {
  name: '',
  scope: 'selected',
  projects: [],
  expiry: '90',
  canCreate: true,
  canRead: false,
};

function toCreateApiKeyInput(values: ApiKeyFormValues) {
  return {
    name: values.name,
    allowedProjects: values.scope === 'all' ? '*' : values.projects,
    expiresInDays: values.expiry === 'never' ? null : Number(values.expiry),
    scopes: [
      ...(values.canCreate ? (['findings:create'] as const) : []),
      ...(values.canRead ? (['findings:read'] as const) : []),
    ],
  };
}

function applyIssues(issues: ZodIssue[], setError: UseFormSetError<ApiKeyFormValues>): string | null {
  let formError: string | null = null;
  let focused = false;
  for (const issue of issues) {
    const field = issue.path[0] === 'name' ? 'name' : issue.path[0] === 'allowedProjects' ? 'projects' : null;
    if (field) {
      setError(field, { type: 'validate', message: issue.message }, { shouldFocus: !focused });
      focused = true;
    } else {
      formError = issue.message;
    }
  }
  return formError;
}

function createErrorMessage(error: unknown): string {
  if (!isApiError(error)) return GENERIC_ERROR_MESSAGE;
  return error.details.map((detail) => detail.message).join(' ') || error.message;
}

export function useCreateApiKeyForm(onCreated: (response: CreateApiKeyResponse) => void) {
  const create = useCreateApiKey();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ApiKeyFormValues>({ defaultValues: DEFAULTS });

  const onSubmit = form.handleSubmit((values) => {
    setFormError(null);
    const parsed = createApiKeySchema.safeParse(toCreateApiKeyInput(values));
    if (!parsed.success) {
      setFormError(applyIssues(parsed.error.issues, form.setError));
      return;
    }
    create.mutate(parsed.data, {
      onSuccess: (response) => onCreated(response),
      onError: (error) => setFormError(createErrorMessage(error)),
    });
  });

  function reset() {
    setFormError(null);
    create.reset();
    form.reset(DEFAULTS);
  }

  return { form, formError, onSubmit, pending: create.isPending, reset };
}

export type CreateApiKeyFormState = ReturnType<typeof useCreateApiKeyForm>;
