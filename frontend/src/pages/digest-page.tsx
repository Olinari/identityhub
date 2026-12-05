import { AsyncBoundary } from '@/components/async-boundary';
import { CardSkeleton } from '@/components/card-skeleton';
import { PageHeader } from '@/components/page-header';
import { RequiredConnectors } from '@/features/connectors';
import { DigestCard } from '@/features/digest';
import { ProjectPicker } from '@/features/jira';
import { useDocumentTitle } from '@/lib/use-document-title';

export default function DigestPage() {
  useDocumentTitle('Blog digest');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Blog digest"
        description="Each new post on the Oasis NHI blog becomes a Jira ticket, with a summary written by AI."
      />
      <AsyncBoundary fallback={<CardSkeleton label="Loading the blog digest…" />} errorTitle="Couldn't load the blog digest">
        <RequiredConnectors needs={{ anthropic: 'writes the summaries', jira: 'takes the tickets' }}>
          {(ready) => <DigestCard ready={ready} renderProjectPicker={(props) => <ProjectPicker {...props} />} />}
        </RequiredConnectors>
      </AsyncBoundary>
    </div>
  );
}
