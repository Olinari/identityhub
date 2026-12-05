import { updateDigestSettingsSchema, type DigestSettingsDto } from '@identityhub/contract';
import { useState, type FormEvent } from 'react';
import { apiErrorMessage } from '@/lib/api';
import { useUpdateDigestSettings } from '../api';

export function useDigestSettingsForm(settings: DigestSettingsDto) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [projectKey, setProjectKey] = useState(settings.projectKey);
  const [projectError, setProjectError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const update = useUpdateDigestSettings();

  function selectProject(key: string) {
    setProjectKey(key);
    setProjectError(undefined);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setProjectError(undefined);
    const parsed = updateDigestSettingsSchema.safeParse({ enabled, projectKey });
    if (!parsed.success) {
      setProjectError(parsed.error.issues[0]?.message);
      return;
    }
    update.mutate(parsed.data, {
      onError: (error) => setFormError(apiErrorMessage(error)),
    });
  }

  return {
    enabled,
    setEnabled,
    projectKey,
    selectProject,
    projectError,
    formError,
    changed: enabled !== settings.enabled || projectKey !== settings.projectKey,
    save,
    pending: update.isPending,
  };
}
