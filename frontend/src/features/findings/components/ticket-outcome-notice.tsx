import type { CreateFindingResponse } from '@identityhub/contract';
import { CircleCheck, Info, X } from 'lucide-react';
import { JiraIssueLink } from '@/components/jira-issue-link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { describeOutcome, describeRedactions, isNewTicket } from '../describe-outcome';

export interface TicketOutcomeNoticeProps {
  response: CreateFindingResponse;
  onDismiss: () => void;
}

export function TicketOutcomeNotice({ response, onDismiss }: TicketOutcomeNoticeProps) {
  const created = isNewTicket(response);
  const sentences = [describeOutcome(response), ...describeRedactions(response.redactions)];

  return (
    <Alert variant={created ? 'success' : 'default'} role="status" className="pr-11">
      {created ? <CircleCheck aria-hidden="true" /> : <Info aria-hidden="true" />}
      <AlertDescription className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p>{sentences.join(' ')}</p>
        <JiraIssueLink issueKey={response.finding.issueKey} href={response.finding.issueUrl} className="no-underline" />
      </AlertDescription>
      <button
        type="button"
        onClick={onDismiss}
        className="absolute right-3 top-3 rounded-sm opacity-70 hover:opacity-100"
      >
        <X className="size-4" aria-hidden="true" />
        <span className="sr-only">Dismiss</span>
      </button>
    </Alert>
  );
}
