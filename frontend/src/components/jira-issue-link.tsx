import { JiraIcon } from '@/components/icons/vendor';
import { cn } from '@/lib/cn';

export interface JiraIssueLinkProps {
  issueKey: string;
  href: string;
  className?: string;
}

/** The issue key is in the accessible name, so a table of "View in Jira" links can be told apart. */
export function JiraIssueLink({ issueKey, href, className }: JiraIssueLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline',
        className,
      )}
    >
      <JiraIcon className="size-3.5 shrink-0" />
      <span>
        {/* Spaces sit outside the hidden spans, so the name reads "View SEC-12 in Jira (opens in a new tab)". */}
        View <span className="sr-only">{issueKey}</span> in Jira{' '}
        <span className="sr-only">(opens in a new tab)</span>
      </span>
    </a>
  );
}
