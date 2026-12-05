import { FINDING_TYPE_LABELS, SEVERITY_LABELS, type FindingSource } from '@identityhub/contract';
import { describeActor, type Actor } from '../../security/tenant-context';
import type { TicketFact } from '../../domain/ticket-tracker';
import type { MaskedFinding } from '../../domain/finding-record';

const BASE_TAG = 'identityhub-nhi';

const REPORTED_THROUGH: Record<FindingSource, string> = {
  ui: ' via IdentityHub web app',
  api: ' via IdentityHub API',
  digest: '',
};

export function ticketFacts(
  finding: MaskedFinding,
  report: { actor: Actor; source: FindingSource; previousIssueKey: string | null; extraFacts?: TicketFact[] },
): TicketFact[] {
  const facts: TicketFact[] = [];
  if (finding.identity) facts.push(['Identity', finding.identity]);
  facts.push(['Finding type', FINDING_TYPE_LABELS[finding.findingType]]);
  facts.push(['Severity', SEVERITY_LABELS[finding.severity]]);
  facts.push(['Reported by', `${describeActor(report.actor)}${REPORTED_THROUGH[report.source]}`]);
  if (report.previousIssueKey) facts.push(['Previously tracked in', `${report.previousIssueKey} (closed)`]);
  facts.push(...(report.extraFacts ?? []));
  return facts;
}

export function ticketTags(finding: MaskedFinding, extraTags: string[] = []): string[] {
  return [
    BASE_TAG,
    `nhi-${finding.findingType.replace(/_/g, '-')}`,
    // A tag, not the tracker's priority field: priority names and screens differ per project.
    `severity-${finding.severity}`,
    ...extraTags,
  ];
}
