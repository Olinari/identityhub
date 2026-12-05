import type { CreateApiKeyResponse } from '@identityhub/contract';
import { useState } from 'react';
import { useFocusWhen } from '@/lib/use-focus-when';
import { useCreateApiKeyForm } from './use-create-api-key-form';

export function useCreateApiKeyDialog() {
  const [open, setOpen] = useState(false);
  // The only place the full key exists in the browser; cleared when the dialog closes.
  const [created, setCreated] = useState<CreateApiKeyResponse | null>(null);
  const form = useCreateApiKeyForm(setCreated);
  // The form that had focus is swapped for the key, so focus is placed deliberately.
  const doneRef = useFocusWhen<HTMLButtonElement>(created);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      setCreated(null);
      form.reset();
    }
  }

  return { open, created, form, doneRef, onOpenChange };
}
