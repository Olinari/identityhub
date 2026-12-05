import type { CreateFindingResponse } from '@identityhub/contract';
import { useState } from 'react';
import { useFocusWhen } from '@/lib/use-focus-when';

interface LastOutcome {
  projectKey: string;
  response: CreateFindingResponse;
}

/** Call it above the dialog: its focus effect must run after the dialog's own close effect. */
export function useTicketCreation(project: string | null) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<LastOutcome | null>(null);
  const createButtonRef = useFocusWhen<HTMLButtonElement>(lastOutcome);

  return {
    dialogOpen,
    setDialogOpen,
    openDialog: () => setDialogOpen(true),
    createButtonRef,
    outcome: lastOutcome && lastOutcome.projectKey === project ? lastOutcome.response : null,
    recordOutcome: (projectKey: string, response: CreateFindingResponse) => setLastOutcome({ projectKey, response }),
    dismissOutcome: () => setLastOutcome(null),
  };
}
