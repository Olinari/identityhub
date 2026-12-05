import type { CreateFindingResponse } from '@identityhub/contract';
import { toast } from 'sonner';
import { JiraIssueLink } from '@/components/jira-issue-link';
import { describeOutcome, isNewTicket } from './describe-outcome';

export function showOutcomeToast(response: CreateFindingResponse): void {
  (isNewTicket(response) ? toast.success : toast.info)(describeOutcome(response), {
    description: <JiraIssueLink issueKey={response.finding.issueKey} href={response.finding.issueUrl} />,
  });
}
