import type { FindingDto } from '@identityhub/contract';
import { JiraIssueLink } from '@/components/jira-issue-link';
import { TableCell, TableRow } from '@/components/ui/table';
import { capitalize, formatDateTime, formatRelativeTime } from '@/lib/format';
import { SeverityBadge } from './severity-badge';
import { StatusBadge } from './status-badge';

export function TicketRow({ finding }: { finding: FindingDto }) {
  return (
    <TableRow>
      <TableCell>
        <SeverityBadge severity={finding.severity} />
      </TableCell>
      <TableCell className="min-w-56">
        {/* The row's main link stays quiet until hovered or focused, so the table still reads as text. */}
        <a
          href={finding.issueUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium underline-offset-4 hover:underline focus-visible:underline"
        >
          {finding.title}{' '}
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span className="font-mono">{finding.issueKey}</span>
          {finding.occurrenceCount > 1 ? (
            <span>
              seen {finding.occurrenceCount} times, last {formatRelativeTime(finding.lastSeenAt)}
            </span>
          ) : null}
        </p>
      </TableCell>
      <TableCell className="whitespace-nowrap text-muted-foreground">
        <time dateTime={finding.createdAt} title={formatDateTime(finding.createdAt)}>
          {capitalize(formatRelativeTime(finding.createdAt))}
        </time>
      </TableCell>
      <TableCell>
        <StatusBadge status={finding.status} />
      </TableCell>
      <TableCell className="text-right">
        <JiraIssueLink issueKey={finding.issueKey} href={finding.issueUrl} className="text-xs" />
      </TableCell>
    </TableRow>
  );
}
