import type { CreateFindingResponse, Redaction } from '@identityhub/contract';
import { pluralize } from '@/lib/format';

export function isNewTicket(response: CreateFindingResponse): boolean {
  return !response.deduplicated && !response.replayed;
}

export function describeOutcome(response: CreateFindingResponse): string {
  const { finding } = response;
  if (response.replayed) {
    return `This ticket was already submitted as ${finding.issueKey}. Nothing new was created.`;
  }
  if (response.deduplicated) {
    const subject = finding.identity ? ` for ${finding.identity}` : '';
    const action = response.commentAdded
      ? 'We added a note instead of a new ticket.'
      : 'No new ticket was created; a note was already added in the last 24 hours.';
    return `${finding.issueKey} is already open${subject}. ${action} Seen ${finding.occurrenceCount} ${pluralize(finding.occurrenceCount, 'time')} so far.`;
  }
  if (finding.owner?.assigned) return `Ticket ${finding.issueKey} created and assigned to ${finding.owner.name}.`;
  if (finding.owner) {
    return `Ticket ${finding.issueKey} created, but Jira couldn’t assign it to ${finding.owner.name}, so it’s unassigned.`;
  }
  return `Ticket ${finding.issueKey} created.`;
}

export function describeRedactions(redactions: Redaction[]): string[] {
  const counts = new Map<string, number>();
  for (const redaction of redactions) {
    counts.set(redaction.label, (counts.get(redaction.label) ?? 0) + redaction.count);
  }
  return [...counts].map(
    ([label, count]) =>
      `${count} ${pluralize(count, label)} ${pluralize(count, 'was', 'were')} masked before sending to Jira.`,
  );
}
