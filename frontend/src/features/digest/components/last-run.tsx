import type { DigestRunDto } from '@identityhub/contract';
import { CircleAlert } from 'lucide-react';
import { JiraIssueLink } from '@/components/jira-issue-link';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { formatDateTime, formatRelativeTime } from '@/lib/format';

export function LastRun({ run }: { run: DigestRunDto }) {
  if (run.outcome === 'failed') {
    return (
      <Alert variant="destructive" role="alert">
        <CircleAlert aria-hidden="true" />
        <AlertTitle>The check {formatRelativeTime(run.at)} didn't file anything</AlertTitle>
        <AlertDescription>{run.error} The next check will try again.</AlertDescription>
      </Alert>
    );
  }

  const when = (
    <time dateTime={run.at} title={formatDateTime(run.at)} className="text-muted-foreground">
      {formatRelativeTime(run.at)}
    </time>
  );
  const post = run.postTitle ? <span className="font-medium">“{run.postTitle}”</span> : 'the newest post';

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <p>
        {run.outcome === 'filed' ? <>Filed {post}</> : <>{post} already has a ticket</>} · {when}
      </p>
      {run.issueKey && run.issueUrl ? <JiraIssueLink issueKey={run.issueKey} href={run.issueUrl} /> : null}
    </div>
  );
}
