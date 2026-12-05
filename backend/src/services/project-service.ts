import type { PersonDto, ProjectDto } from '@identityhub/contract';
import type { WithTicketTracker } from '../domain/ticket-tracker';

/** The projects and people in the workspace's ticket system, for the pickers. */
export class ProjectService {
  constructor(private readonly withTracker: WithTicketTracker) {}

  search(tenantId: string, query: string | undefined): Promise<ProjectDto[]> {
    return this.withTracker(tenantId, undefined, (tracker) => tracker.searchProjects(query));
  }

  searchPeople(tenantId: string, projectKey: string, query: string | undefined): Promise<PersonDto[]> {
    return this.withTracker(tenantId, projectKey, (tracker) => tracker.searchAssignable(projectKey, query));
  }
}
