import type { FindingOwner, PersonDto, ProjectDto, Severity } from '@identityhub/contract';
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
import type { CreateSetup, CreateSetupCache } from './create-setup-cache';
import { JiraError, type JiraClient, type JiraIssueType, type JiraUser } from './jira-client';
import { toAppError } from './jira-error-messages';

const DELETED: TicketStatus = { name: 'Deleted', category: 'deleted' };
/** Jira's default priority names. A project without the matching one simply gets no priority. */
const PRIORITY_FOR: Record<Severity, string> = { critical: 'Highest', high: 'High', medium: 'Medium', low: 'Low' };
/** Jira refused, so it certainly created nothing. Any other failure after sending may hide a created issue. */
const REFUSED_STATUSES = new Set([400, 401, 403, 404, 429]);

/** Raw JiraErrors are left to escape: ConnectionService.withClient words them. */
export class JiraTicketTracker implements TicketTracker {
  constructor(
    private readonly client: JiraClient,
    private readonly settings: JiraSettings,
    private readonly setups: CreateSetupCache,
    private readonly tenantId: string,
  ) {}

  async createTicket(ticket: NewTicket): Promise<CreatedTicket> {
    const setup = await this.setupFor(ticket.project);
    // Looked up before the create, so a lookup failure never touches a created issue.
    const assignee = ticket.owner ? await this.findAssignable(ticket.project, ticket.owner) : null;
    let key: string;
    try {
      ({ key } = await this.client.createIssue({
        projectKey: ticket.project,
        issueTypeId: setup.issueTypeId,
        summary: ticket.title,
        description: findingDescriptionToAdf(ticket.facts, ticket.description),
        labels: [...ticket.tags, referenceLabel(ticket.reference)],
        priorityName: priorityFor(ticket.severity, setup.priorities),
      }));
    } catch (error) {
      if (error instanceof JiraError && REFUSED_STATUSES.has(error.status ?? 0)) throw error;
      throw new TicketCreateUnconfirmed(toAppError(error, { projectKey: ticket.project }));
    }
    // Assigned after the create, through its own endpoint, so a create screen without an assignee field still works.
    const assigned = assignee
      ? await this.client.assignIssue(key, assignee.accountId).then(
          () => true,
          () => false,
        )
      : false;
    // The first status depends on the workflow. If this read fails, the next list load fills it in.
    const status = await this.client.getIssueSnapshot(key).then(
      (snapshot) => snapshot.status,
      () => null,
    );
    const owner = ticket.owner ? { name: assignee?.displayName ?? ownerLabel(ticket.owner), assigned } : null;
    return { key, url: this.issueUrl(key), status, owner };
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

  async searchAssignable(project: string, query: string | undefined): Promise<PersonDto[]> {
    const users = await this.client.searchAssignableUsers(project, { query: query ?? '' });
    return users.map((user) => ({ accountId: user.accountId, name: user.displayName }));
  }

  async assertCanCreateIn(project: string): Promise<void> {
    chooseIssueType(project, await this.client.getCreatableIssueTypes(project));
  }

  private setupFor(project: string): Promise<CreateSetup> {
    const cacheKey = [this.tenantId, this.settings.siteUrl, project].join('|');
    return this.setups.get(cacheKey, async () => {
      const issueTypeId = chooseIssueType(project, await this.client.getCreatableIssueTypes(project)).id;
      // A screen Jira won't describe just means no priority; the ticket is still created.
      const priorities = await this.client.getCreatePriorities(project, issueTypeId).catch(() => null);
      return { issueTypeId, priorities };
    });
  }

  /** Null when Jira doesn't know the owner or won't let them be assigned here: the ticket is then left unassigned. */
  private async findAssignable(project: string, owner: FindingOwner): Promise<JiraUser | null> {
    const search = 'accountId' in owner ? { accountId: owner.accountId } : { query: owner.email };
    const users = await this.client.searchAssignableUsers(project, search).catch(() => []);
    if ('accountId' in owner) return users.find((user) => user.accountId === owner.accountId) ?? null;
    // An email search can also match other people by name; only a single match is taken as them.
    return users.length === 1 ? users[0]! : null;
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

function priorityFor(severity: Severity, allowed: string[] | null): string | null {
  const wanted = PRIORITY_FOR[severity].toLowerCase();
  return allowed?.find((name) => name.toLowerCase() === wanted) ?? null;
}

function ownerLabel(owner: FindingOwner): string {
  return 'email' in owner ? owner.email : owner.accountId;
}

/** Ties a Jira issue to the attempt that created it, so a lost answer can be settled later. */
function referenceLabel(reference: string): string {
  return `identityhub-ref-${reference}`;
}
