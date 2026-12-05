import type { ProjectDto } from '@identityhub/contract';
import type { WithTicketTracker } from '../domain/ticket-tracker';

/** The projects in the workspace's ticket system, for the project pickers. */
export class ProjectService {
  constructor(private readonly withTracker: WithTicketTracker) {}

  search(tenantId: string, query: string | undefined): Promise<ProjectDto[]> {
    return this.withTracker(tenantId, undefined, (tracker) => tracker.searchProjects(query));
  }
}
