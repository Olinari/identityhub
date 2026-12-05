import type { ProjectDto } from '@identityhub/contract';
import type { JiraSettings } from '../connectors/connector';
import { AppError } from '../../errors/app-error';
import { TicketCreateUnconfirmed } from '../../errors/ticket-create-unconfirmed';
import type {
  CreatedTicket,
  FoundTicket,
  NewTicket,
  TicketState,
  TicketStatus,
  TicketTracker,
} from '../../domain/ticket-tracker';
import { findingDescriptionToAdf, textToAdf } from './adf';
import type { IssueTypeCache } from './issue-type-cache';
import { JiraError, type JiraClient, type JiraIssueType } from './jira-client';
import { toAppError } from './jira-error-messages';

const DELETED: TicketStatus = { name: 'Deleted', category: 'deleted' };
/** Jira refused, so it certainly created nothing. Any other failure after sending may hide a created issue. */
const REFUSED_STATUSES = new Set([400, 401, 403, 404, 429]);

/** Raw JiraErrors are left to escape: ConnectionService.withClient words them. */
export class JiraTicketTracker implements TicketTracker {
  constructor(
    private readonly client: JiraClient,
    private readonly settings: JiraSettings,
    private readonly issueTypes: IssueTypeCache,
    private readonly tenantId: string,
  ) {}

  async createTicket(ticket: NewTicket): Promise<CreatedTicket> {
    const issueTypeId = await this.issueTypeFor(ticket.project);
    let key: string;
    try {
      ({ key } = await this.client.createIssue({
        projectKey: ticket.project,
        issueTypeId,
        summary: ticket.title,
        description: findingDescriptionToAdf(ticket.facts, ticket.description),
        labels: [...ticket.tags, referenceLabel(ticket.reference)],
      }));
    } catch (error) {
      if (error instanceof JiraError && REFUSED_STATUSES.has(error.status ?? 0)) throw error;
      throw new TicketCreateUnconfirmed(toAppError(error, { projectKey: ticket.project }));
    }
    // The first status depends on the workflow. If this read fails, the next list load fills it in.
    const status = await this.client.getIssueSnapshot(key).then(
      (snapshot) => snapshot.status,
      () => null,
    );
    return { key, url: this.issueUrl(key), status };
  }

  async readTicket(key: string): Promise<TicketState> {
    try {
      const snapshot = await this.client.getIssueSnapshot(key);
      return { status: snapshot.status, title: snapshot.summary };
    } catch (error) {
      if (error instanceof JiraError && error.status === 404) return { status: DELETED };
      throw error;
    }
  }

  async findByReference(project: string, reference: string): Promise<FoundTicket | undefined> {
    const found = await this.client.findIssueByLabel(project, referenceLabel(reference));
    if (!found) return undefined;
    const { status, summary } = found.snapshot;
    return { key: found.key, url: this.issueUrl(found.key), status, title: summary };
  }

  addComment(key: string, text: string): Promise<void> {
    return this.client.addComment(key, textToAdf(text));
  }

  searchProjects(query: string | undefined): Promise<ProjectDto[]> {
    return this.client.searchProjects(query);
  }

  async assertCanCreateIn(project: string): Promise<void> {
    chooseIssueType(project, await this.client.getCreatableIssueTypes(project));
  }

  private issueTypeFor(project: string): Promise<string> {
    const cacheKey = [this.tenantId, this.settings.siteUrl, project].join('|');
    return this.issueTypes.get(
      cacheKey,
      async () => chooseIssueType(project, await this.client.getCreatableIssueTypes(project)).id,
    );
  }

  private issueUrl(key: string): string {
    return `${this.settings.siteUrl}/browse/${key}`;
  }
}

/** "Task" if the project has it, else its first type. Sub-tasks need a parent, so never those. */
function chooseIssueType(project: string, types: JiraIssueType[]): JiraIssueType {
  const candidates = types.filter((type) => !type.subtask);
  const chosen = candidates.find((type) => type.name.toLowerCase() === 'task') ?? candidates[0];
  if (!chosen) throw new AppError('rejected', 'jira_forbidden', `Your Jira account can't create issues in ${project}.`);
  return chosen;
}

/** Ties a Jira issue to the attempt that created it, so a lost answer can be settled later. */
function referenceLabel(reference: string): string {
  return `identityhub-ref-${reference}`;
}
