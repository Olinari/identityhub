import type { CreateFindingResponse } from '@identityhub/contract';
import type { ReactNode } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { useCreateTicketForm } from '../hooks/use-create-ticket-form';
import type { OwnerField } from '../owner-field';
import { CreateTicketForm } from './create-ticket-form';

export interface CreateTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectKey: string;
  projectLabel: ReactNode;
  ownerField: OwnerField;
  onCreated: (response: CreateFindingResponse) => void;
}

/** The form stays mounted while closed, so typed text survives reopening; only a successful create clears it. */
export function CreateTicketDialog({
  open,
  onOpenChange,
  projectKey,
  projectLabel,
  ownerField,
  onCreated,
}: CreateTicketDialogProps) {
  const close = () => onOpenChange(false);
  const ticketForm = useCreateTicketForm({ projectKey, onCreated, onClose: close });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      // While Jira is being asked, the answer must not be lost: no Escape, no backdrop, no Cancel.
      dismissible={!ticketForm.pending}
      title={<>Create ticket in {projectLabel}</>}
      description="Reports a non-human identity finding. A ticket is created in this Jira project."
      className="max-w-xl"
    >
      <CreateTicketForm state={ticketForm} ownerField={ownerField} onCancel={close} />
    </Dialog>
  );
}
