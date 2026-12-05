import { AsyncBoundary } from '@/components/async-boundary';
import { CardSkeleton } from '@/components/card-skeleton';
import { PageHeader } from '@/components/page-header';
import { AnthropicConnectorCard, JiraConnectorCard } from '@/features/connectors';
import { useDocumentTitle } from '@/lib/use-document-title';

export default function ConnectorsPage() {
  useDocumentTitle('Connectors');

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Connectors"
        description="The outside services this workspace uses, each with its own credential. Credentials are checked with the service before they're saved, and stored encrypted."
      />
      {/* Both cards read one request, so they load and fail together. */}
      <AsyncBoundary
        fallback={
          <>
            <CardSkeleton label="Loading the Jira connection…" />
            <CardSkeleton label="Loading the Anthropic connection…" />
          </>
        }
        errorTitle="Couldn't load the connectors"
      >
        <JiraConnectorCard />
        <AnthropicConnectorCard />
      </AsyncBoundary>
    </div>
  );
}
