import { AsyncBoundary } from '@/components/async-boundary';
import { PageHeader } from '@/components/page-header';
import { useSession } from '@/features/auth';
import { JiraConnectionGate } from '@/features/connectors';
import {
  ChooseProjectEmptyState,
  CreateTicketButton,
  CreateTicketDialog,
  RecentTickets,
  TicketOutcomeNotice,
  TicketsPageSkeleton,
  useTicketCreation,
  useTicketsNavigation,
} from '@/features/findings';
import { PersonPicker, ProjectName, ProjectPicker } from '@/features/jira';
import { useDocumentTitle } from '@/lib/use-document-title';

export default function TicketsPage() {
  useDocumentTitle('Tickets');
  const userId = useSession()?.user.id;
  const { project, shownProject, view, isNavigating, selectProject, changeView } = useTicketsNavigation(userId);
  const creation = useTicketCreation(project);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tickets"
        description="Tickets IdentityHub created in your Jira project for non-human identity findings."
      />
      <AsyncBoundary fallback={<TicketsPageSkeleton />} errorTitle="Couldn't load your Jira connection">
        <JiraConnectionGate>
          {({ usable }) => (
            <>
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1 basis-64">
                  <ProjectPicker value={shownProject} onChange={selectProject} disabled={!usable} />
                </div>
                <CreateTicketButton
                  ref={creation.createButtonRef}
                  onClick={creation.openDialog}
                  usable={usable}
                  hasProject={project !== null}
                />
              </div>

              {creation.outcome ? (
                <TicketOutcomeNotice response={creation.outcome} onDismiss={creation.dismissOutcome} />
              ) : null}

              {project ? (
                <>
                  <RecentTickets
                    projectKey={project}
                    projectLabel={<ProjectName projectKey={project} keyOnly={!usable} />}
                    view={view}
                    onViewChange={changeView}
                    isNavigating={isNavigating}
                    onCreateTicket={usable ? creation.openDialog : null}
                  />
                  <CreateTicketDialog
                    open={creation.dialogOpen}
                    onOpenChange={creation.setDialogOpen}
                    projectKey={project}
                    projectLabel={<ProjectName projectKey={project} withKey keyOnly={!usable} />}
                    ownerField={(field) => <PersonPicker projectKey={project} {...field} />}
                    onCreated={(response) => creation.recordOutcome(project, response)}
                  />
                </>
              ) : (
                <ChooseProjectEmptyState />
              )}
            </>
          )}
        </JiraConnectionGate>
      </AsyncBoundary>
    </div>
  );
}
