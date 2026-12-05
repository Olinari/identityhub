import { Inbox, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export interface NoTicketsEmptyStateProps {
  projectKey: string;
  onCreateTicket: (() => void) | null;
}

export function NoTicketsEmptyState({ projectKey, onCreateTicket }: NoTicketsEmptyStateProps) {
  return (
    <EmptyState
      icon={<Inbox />}
      title="No tickets yet"
      description={`Nothing has been reported to ${projectKey} from IdentityHub. Create the first ticket here, or let a scanner create it with an API key.`}
      action={
        <Button onClick={onCreateTicket ?? undefined} disabled={!onCreateTicket}>
          <Plus aria-hidden="true" />
          Create ticket
        </Button>
      }
    />
  );
}
