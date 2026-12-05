import { randomUUID } from 'node:crypto';
import {
  FINDINGS_PAGE_SIZE,
  type CreateFindingInput,
  type CreateFindingResponse,
  type FindingDto,
  type FindingListResponse,
  type FindingResponse,
  type FindingSortField,
  type FindingSource,
  type Redaction,
  type SortOrder,
} from '@identityhub/contract';
import { describeActor, type TenantContext } from '../../security/tenant-context';
import type { Config } from '../../config';
import { computeFingerprint } from './compute-fingerprint';
import { maskFinding } from './mask-finding';
import { staleReason } from '../../errors/stale-reason';
import { ticketFacts, ticketTags } from './ticket-content';
import { ticketErrors } from '../../errors/ticket-errors';
import { toPublicFinding } from './to-public-finding';
import type { Clock } from '../../infrastructure/clock';
import { AppError, errors } from '../../errors/app-error';
import { isCreated, type CreatedFindingRecord, type FindingRecord, type MaskedFinding } from '../../domain/finding-record';
import type { FindingRepository } from '../../repositories/tenant/finding-repository';
import type { ForTenant } from '../../repositories/tenant/for-tenant';
import { TicketCreateUnconfirmed } from '../../errors/ticket-create-unconfirmed';
import type { CreatedTicket, TicketFact, TicketTracker, WithTicketTracker } from '../../domain/ticket-tracker';

const STATUS_MAX_AGE_MS = 60 * 1000;
/** Longer than any create request and than the tracker's search lag, so "no such ticket" can be believed. */
const UNCONFIRMED_SETTLE_MS = 2 * 60 * 1000;

export interface CreateFindingOptions {
  source: FindingSource;
  idempotencyKey?: string;
  /** Extra header lines. Set by the server, never from the caller's text, so they can't be edited away. */
  extraFacts?: TicketFact[];
  extraLabels?: string[];
}

export interface CreateFindingResult extends CreateFindingResponse {
  /** True for a new ticket (HTTP 201); false for a repeat or a replay (HTTP 200). */
  created: boolean;
}

export interface ListFindingsQuery {
  projectKey: string;
  page: number;
  sort: FindingSortField;
  order: SortOrder;
  /** Re-read statuses from the tracker even if they were checked a moment ago. */
  refresh: boolean;
}

/** The single path every finding takes: permission, secret masking, replay check, repeat check, then the tracker. */
export class FindingService {
  constructor(
    private readonly findings: ForTenant<FindingRepository>,
    private readonly withTracker: WithTicketTracker,
    private readonly config: Config,
    private readonly clock: Clock,
  ) {}

  /** Rows come from our own records (tenant-scoped); only status and title are refreshed from the tracker. */
  async list(ctx: TenantContext, query: ListFindingsQuery): Promise<FindingListResponse> {
    const { tenantId } = ctx;
    const findings = this.findings(tenantId);
    const pageOptions = { page: query.page, pageSize: FINDINGS_PAGE_SIZE, sort: query.sort, order: query.order };
    const now = this.clock.now();

    // Best effort: a create whose answer was lost may still have made a ticket, so it shows up without a retry.
    const unresolved = findings.listUnresolved(
      query.projectKey,
      new Date(now.getTime() - UNCONFIRMED_SETTLE_MS).toISOString(),
      FINDINGS_PAGE_SIZE,
    );
    if (unresolved.length > 0) {
      try {
        await this.withTracker(tenantId, query.projectKey, async (tracker) => {
          for (const row of unresolved) await this.settleWith(tracker, row);
        });
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
      }
    }

    let rows = findings.listPage(query.projectKey, pageOptions);
    const due = rows.filter(
      (row) =>
        query.refresh ||
        !row.statusCheckedAt ||
        now.getTime() - new Date(row.statusCheckedAt).getTime() > STATUS_MAX_AGE_MS,
    );

    let statusStaleReason: string | null = null;
    if (due.length > 0) {
      try {
        await this.withTracker(tenantId, query.projectKey, async (tracker) => {
          const states = await Promise.all(due.map((row) => tracker.readTicket(row.issueKey)));
          due.forEach((row, index) => {
            findings.recordTicketState(row.id, { ...states[index]!, checkedAt: now.toISOString() });
          });
        });
        // Read again: a changed status can change the order when sorting by status.
        rows = findings.listPage(query.projectKey, pageOptions);
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        statusStaleReason = staleReason(error);
      }
    }

    return {
      findings: rows.map(toPublicFinding),
      total: findings.count(query.projectKey),
      page: query.page,
      pageSize: FINDINGS_PAGE_SIZE,
      sort: query.sort,
      order: query.order,
      statusStale: statusStaleReason !== null,
      statusStaleReason,
    };
  }

  async get(ctx: TenantContext, id: string): Promise<FindingResponse> {
    const findings = this.findings(ctx.tenantId);
    const found = findings.getById(id);
    // Outside the key's projects or unconfirmed reads as not found, so its existence isn't revealed.
    if (!found || !isCreated(found) || (ctx.allowedProjects && !ctx.allowedProjects.includes(found.projectKey))) {
      throw errors.notFound('Finding');
    }
    let record: CreatedFindingRecord = found;

    const now = this.clock.now();
    let statusStaleReason: string | null = null;
    const checkedAt = record.statusCheckedAt ? new Date(record.statusCheckedAt).getTime() : 0;
    if (now.getTime() - checkedAt > STATUS_MAX_AGE_MS) {
      try {
        const state = await this.withTracker(ctx.tenantId, record.projectKey, (tracker) =>
          tracker.readTicket(record.issueKey),
        );
        findings.recordTicketState(record.id, { ...state, checkedAt: now.toISOString() });
        record = findings.getById(record.id) as CreatedFindingRecord;
      } catch (error) {
        if (!(error instanceof AppError)) throw error;
        statusStaleReason = staleReason(error);
      }
    }
    return { finding: toPublicFinding(record), statusStale: statusStaleReason !== null, statusStaleReason };
  }

  findFiled(tenantId: string, idempotencyKey: string): FindingDto | undefined {
    const row = this.findings(tenantId).findByIdempotencyKey(idempotencyKey);
    return row && isCreated(row) ? toPublicFinding(row) : undefined;
  }

  async create(
    ctx: TenantContext,
    input: CreateFindingInput,
    options: CreateFindingOptions,
  ): Promise<CreateFindingResult> {
    assertProjectAllowed(ctx, input.projectKey);

    // Mask first, so no later step (the tracker, the database, a log line, an error) sees the original text.
    const { masked, redactions } = maskFinding(input);
    // A hash, so it can use the unmasked identity without storing it.
    const fingerprint = input.identity
      ? computeFingerprint(input.projectKey, input.identity, input.findingType)
      : null;

    return this.createMasked(ctx, masked, fingerprint, redactions, options);
  }

  private async createMasked(
    ctx: TenantContext,
    input: MaskedFinding,
    fingerprint: string | null,
    redactions: Redaction[],
    options: CreateFindingOptions,
  ): Promise<CreateFindingResult> {
    const { tenantId } = ctx;
    const findings = this.findings(tenantId);

    // Replay: the same request sent again. Settling releases an earlier attempt the tracker never acted on.
    if (options.idempotencyKey) {
      const earlier = await this.settle(tenantId, findings.findByIdempotencyKey(options.idempotencyKey));
      if (earlier) {
        const sameRequest = earlier.requestHash
          ? earlier.requestHash === input.requestHash
          : earlier.projectKey === input.projectKey;
        if (!sameRequest) {
          throw new AppError(
            'rejected',
            'idempotency_key_reused',
            'This Idempotency-Key was already used for a different request. Use a new key for a new finding.',
          );
        }
        return {
          created: false,
          finding: toPublicFinding(earlier),
          deduplicated: false,
          replayed: true,
          commentAdded: false,
          redactions,
        };
      }
    }

    // Repeat: the same problem reported again in a new request.
    let previousIssueKey: string | null = null;
    if (fingerprint) {
      const existing = await this.settle(tenantId, findings.findActiveByFingerprint(fingerprint));
      if (existing) {
        const state = await this.withTracker(tenantId, existing.projectKey, (tracker) =>
          tracker.readTicket(existing.issueKey),
        );
        findings.recordTicketState(existing.id, {
          ...state,
          checkedAt: this.clock.now().toISOString(),
        });
        if (state.status.category === 'todo' || state.status.category === 'in_progress') {
          return this.recordRepeat(ctx, existing, redactions);
        }
        // Closed or deleted in the tracker: the problem is back, so it gets a new ticket.
        findings.deactivate(existing.id);
        previousIssueKey = existing.issueKey;
      }
    }

    // Saved before the tracker is called, so after a lost answer or a crash a retry finds this attempt.
    const now = this.clock.now().toISOString();
    const reservation = findings.reserve({
      id: randomUUID(),
      projectKey: input.projectKey,
      title: input.title,
      identity: input.identity,
      findingType: input.findingType,
      severity: input.severity,
      fingerprint,
      previousIssueKey,
      source: options.source,
      createdByUserId: ctx.actor.type === 'user' ? ctx.actor.id : null,
      createdByApiKeyId: ctx.actor.type === 'apiKey' ? ctx.actor.id : null,
      idempotencyKey: options.idempotencyKey ?? null,
      requestHash: input.requestHash,
      createdAt: now,
    });
    // A request for the same finding got here first; the unique index kept this one out.
    if (!reservation) throw ticketErrors.stillUnconfirmed();

    let created: CreatedTicket;
    try {
      created = await this.withTracker(tenantId, input.projectKey, (tracker) =>
        tracker.createTicket({
          project: input.projectKey,
          title: input.title,
          facts: ticketFacts(input, {
            actor: ctx.actor,
            source: options.source,
            previousIssueKey,
            extraFacts: options.extraFacts,
          }),
          description: input.description,
          tags: ticketTags(input, options.extraLabels),
          reference: reservation.id,
          severity: input.severity,
          owner: input.owner,
        }),
      );
    } catch (error) {
      const retrySafe = Boolean(options.idempotencyKey || fingerprint);
      throw this.failedCreate(tenantId, reservation.id, error, retrySafe);
    }

    const finding = findings.confirm(reservation.id, {
      issueKey: created.key,
      issueUrl: created.url,
      status: created.status,
      owner: created.owner,
      now: this.clock.now().toISOString(),
    });

    return {
      created: true,
      finding: toPublicFinding(finding),
      deduplicated: false,
      replayed: false,
      commentAdded: false,
      redactions,
    };
  }

  /** Releases the intent if the tracker certainly created nothing; otherwise keeps it as unknown, to settle later. */
  private failedCreate(tenantId: string, id: string, error: unknown, retrySafe: boolean): unknown {
    if (error instanceof TicketCreateUnconfirmed) {
      this.findings(tenantId).markUnknown(id, this.clock.now().toISOString());
      return ticketErrors.createUnconfirmed(error.cause instanceof AppError ? error.cause.kind : 'upstream_failed', retrySafe);
    }
    this.findings(tenantId).release(id);
    return error;
  }

  /** If the tracker can't tell yet, a 409 rather than a guess that could duplicate the ticket. */
  private async settle(tenantId: string, row: FindingRecord | undefined): Promise<CreatedFindingRecord | undefined> {
    if (!row || isCreated(row)) return row as CreatedFindingRecord | undefined;
    const outcome = await this.withTracker(tenantId, row.projectKey, (tracker) => this.settleWith(tracker, row));
    if (outcome === 'unconfirmed') throw ticketErrors.stillUnconfirmed();
    return outcome === 'absent' ? undefined : outcome;
  }

  private async settleWith(
    tracker: TicketTracker,
    row: FindingRecord,
  ): Promise<CreatedFindingRecord | 'absent' | 'unconfirmed'> {
    const found = await tracker.findByReference(row.projectKey, row.id);
    const now = this.clock.now();
    if (found) {
      return this.findings(row.tenantId).confirm(row.id, {
        issueKey: found.key,
        issueUrl: found.url,
        status: found.status,
        title: found.title,
        now: now.toISOString(),
      });
    }
    // Search lags behind a create, so "not found" is only believed for an old enough attempt.
    if (now.getTime() - new Date(row.stateChangedAt).getTime() >= UNCONFIRMED_SETTLE_MS) {
      this.findings(row.tenantId).release(row.id);
      return 'absent';
    }
    return 'unconfirmed';
  }

  private async recordRepeat(
    ctx: TenantContext,
    existing: CreatedFindingRecord,
    redactions: Redaction[],
  ): Promise<CreateFindingResult> {
    const now = this.clock.now();
    // Throttled, or a nightly scanner would move the noise from the ticket list into everyone's inbox.
    const commentDue =
      !existing.lastCommentedAt ||
      now.getTime() - new Date(existing.lastCommentedAt).getTime() >= this.config.repeatCommentIntervalMs;

    if (commentDue) {
      const report = existing.occurrenceCount + 1;
      await this.withTracker(ctx.tenantId, existing.projectKey, (tracker) =>
        tracker.addComment(
          existing.issueKey,
          `Seen again by IdentityHub on ${now.toISOString().slice(0, 10)} (report ${report}, from ${describeActor(ctx.actor)}). ` +
            'No new ticket was created because this one is still open.',
        ),
      );
    }

    const updated = this.findings(ctx.tenantId).recordRepeat(existing.id, {
      now: now.toISOString(),
      commented: commentDue,
    });
    return {
      created: false,
      finding: toPublicFinding(updated),
      deduplicated: true,
      replayed: false,
      commentAdded: commentDue,
      redactions,
    };
  }
}

function assertProjectAllowed(ctx: TenantContext, projectKey: string): void {
  if (ctx.allowedProjects && !ctx.allowedProjects.includes(projectKey)) {
    throw new AppError(
      'forbidden',
      'project_not_allowed',
      `This API key is not allowed to create findings in project ${projectKey}.`,
    );
  }
}
