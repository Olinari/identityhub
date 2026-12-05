import type { FindingOwner, JiraStatus, PersonDto, ProjectDto, Severity } from '@identityhub/contract';

/** The contract's name for it; any tracker maps its statuses onto these categories. */
export type TicketStatus = JiraStatus;

export type TicketFact = [name: string, value: string];

export interface NewTicket {
  project: string;
  title: string;
  /** Shown as a header above the description. */
  facts: TicketFact[];
  description: string;
  tags: string[];
  /** Our id for this attempt, so findByReference can find the ticket if the create's answer is lost. */
  reference: string;
  /** Sets the tracker's priority where the project allows it. */
  severity: Severity;
  owner: FindingOwner | null;
}

export interface CreatedTicket {
  key: string;
  url: string;
  /** Null if it couldn't be read right after the create. */
  status: TicketStatus | null;
  /** Null without an owner. `assigned` is false when the tracker couldn't assign them. */
  owner: { name: string; assigned: boolean } | null;
}

export interface TicketState {
  status: TicketStatus;
  title?: string;
}

export interface FoundTicket extends TicketState {
  key: string;
  url: string;
}

export interface TicketTracker {
  createTicket(ticket: NewTicket): Promise<CreatedTicket>;
  /** A deleted ticket reads as the "deleted" status, not an error. */
  readTicket(key: string): Promise<TicketState>;
  /** Search lags behind a create, so "not found" right after one is not proof. */
  findByReference(project: string, reference: string): Promise<FoundTicket | undefined>;
  addComment(key: string, text: string): Promise<void>;
  /** Throws if this account can't create tickets in the project. */
  assertCanCreateIn(project: string): Promise<void>;
  /** The projects tickets can go into, matching the query by name or key. */
  searchProjects(query: string | undefined): Promise<ProjectDto[]>;
  /** People a ticket in the project can be assigned to, matching the query by name or email. */
  searchAssignable(project: string, query: string | undefined): Promise<PersonDto[]>;
}

/** Failures reach fn's caller as AppErrors worded for the project. */
export type WithTicketTracker = <T>(
  tenantId: string,
  project: string | undefined,
  fn: (tracker: TicketTracker) => Promise<T>,
) => Promise<T>;
