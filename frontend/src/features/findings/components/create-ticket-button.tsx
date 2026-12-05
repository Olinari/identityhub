import { Plus } from 'lucide-react';
import { useId, type Ref } from 'react';
import { Button } from '@/components/ui/button';

export interface CreateTicketButtonProps {
  ref: Ref<HTMLButtonElement>;
  onClick: () => void;
  usable: boolean;
  hasProject: boolean;
}

export function CreateTicketButton({ ref, onClick, usable, hasProject }: CreateTicketButtonProps) {
  const hintId = useId();
  const blocked = !usable
    ? 'Reconnect Jira to create tickets.'
    : !hasProject
      ? 'Choose a project to create a ticket.'
      : null;

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <Button ref={ref} onClick={onClick} disabled={blocked !== null} aria-describedby={blocked ? hintId : undefined}>
        <Plus aria-hidden="true" />
        Create ticket
      </Button>
      {blocked ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {blocked}
        </p>
      ) : null}
    </div>
  );
}
