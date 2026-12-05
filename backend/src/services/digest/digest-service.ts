import type { DigestRunDto, DigestSettingsDto, UpdateDigestSettingsInput } from '@identityhub/contract';
import type { TenantContext } from '../../security/tenant-context';
import type { Config } from '../../config';
import { BlogError, type BlogPost, type BlogSource } from '../../integrations/blog/blog-source';
import { digestIdempotencyKey, postToFinding } from './post-to-finding';
import { SummaryError } from '../../errors/summary-error';
import { PROMPT_VERSION, summarizePost, type Summary } from './summarize-post';
import type { Clock } from '../../infrastructure/clock';
import { AppError, errors } from '../../errors/app-error';
import type { DigestScheduleRepository } from '../../repositories/system/digest-schedule-repository';
import type { DigestSummaryRepository } from '../../repositories/system/digest-summary-repository';
import type { DigestSettingsRepository } from '../../repositories/tenant/digest-settings-repository';
import type { ForTenant } from '../../repositories/tenant/for-tenant';
import type { WithTicketTracker } from '../../domain/ticket-tracker';
import type { ConnectionService } from '../connection-service';
import type { FindingService } from '../findings/finding-service';

const HOUR = 60 * 60 * 1000;
export const DIGEST_TICK_MS = 60 * 1000;
const POSTS_MAX_AGE_MS = 10 * 60 * 1000;
const FAILED_POSTS_MAX_AGE_MS = 60 * 1000;
const RETRY_FAILED_AFTER_MS = HOUR;
const PASSING_FAILURES = new Set(['jira_timeout', 'jira_unreachable', 'jira_unavailable', 'jira_rate_limited']);

/** How long a check may wait on the tracker; past maxWaitMs it gives up and the next check is the retry. */
interface Patience {
  backoffMs: readonly number[];
  maxWaitMs: number;
}
const SCHEDULED: Patience = { backoffMs: [1_000, 4_000], maxWaitMs: 60_000 };
/** Someone is waiting on "Check now": one quick retry, then an answer. */
const INTERACTIVE: Patience = { backoffMs: [1_000], maxWaitMs: 5_000 };

/** The minimum the digest needs from a logger. Fastify's fits. */
export interface DigestLog {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
  error(details: object, message: string): void;
}

/**
 * Files each new NHI blog post as one ticket with an AI summary. The post URL is the idempotency key,
 * so a post is filed once per workspace. Summaries hold nothing of a workspace, so all workspaces share them.
 */
export class DigestService {
  private recent: { posts: Promise<BlogPost[]>; expiresAt: number } | null = null;
  private readonly summariesInFlight = new Map<string, Promise<Summary>>();
  private readonly runsInFlight = new Map<string, Promise<void>>();

  constructor(
    private readonly settings: ForTenant<DigestSettingsRepository>,
    private readonly schedule: DigestScheduleRepository,
    private readonly summaries: DigestSummaryRepository,
    private readonly findings: FindingService,
    private readonly connections: ConnectionService,
    private readonly withTracker: WithTicketTracker,
    private readonly blog: BlogSource,
    private readonly config: Config,
    private readonly clock: Clock,
    private readonly log: DigestLog,
  ) {}

  getSettings(tenantId: string): DigestSettingsDto {
    const record = this.settings(tenantId).get();
    return {
      enabled: record?.enabled ?? false,
      projectKey: record?.projectKey ?? null,
      intervalHours: this.config.digest.intervalMs > 0 ? this.config.digest.intervalMs / HOUR : null,
      lastRun: record?.lastRun ?? null,
    };
  }

  async updateSettings(
    user: { tenantId: string; userId: string },
    input: UpdateDigestSettingsInput,
  ): Promise<DigestSettingsDto> {
    if (input.enabled) {
      // Checked now rather than at the first run.
      this.connections.assertUsable(user.tenantId, 'anthropic');
      const projectKey = input.projectKey!;
      await this.withTracker(user.tenantId, projectKey, (tracker) => tracker.assertCanCreateIn(projectKey));
    }
    this.settings(user.tenantId).save({
      enabled: input.enabled,
      projectKey: input.projectKey,
      updatedBy: user.userId,
      now: this.clock.now().toISOString(),
    });
    return this.getSettings(user.tenantId);
  }

  async runNow(ctx: TenantContext): Promise<DigestSettingsDto> {
    const record = this.settings(ctx.tenantId).get();
    if (!record?.enabled || !record.projectKey) throw errors.digestOff();
    await this.runOnce(ctx.tenantId, record.projectKey, INTERACTIVE);
    return this.getSettings(ctx.tenantId);
  }

  async runDue(): Promise<void> {
    if (this.config.digest.intervalMs <= 0) return;
    const now = this.clock.now().getTime();
    const due = this.schedule.listDue({
      lastRunBefore: new Date(now - this.config.digest.intervalMs).toISOString(),
      failedRunBefore: new Date(now - Math.min(RETRY_FAILED_AFTER_MS, this.config.digest.intervalMs)).toISOString(),
    });
    for (const tenantId of due) {
      // Read again: the workspace may have turned the digest off while earlier ones ran.
      const record = this.settings(tenantId).get();
      if (!record?.enabled || !record.projectKey) continue;
      try {
        await this.runOnce(tenantId, record.projectKey, SCHEDULED);
      } catch (error) {
        this.log.error({ err: error, tenantId }, 'blog digest check failed unexpectedly');
      }
    }
  }

  private runOnce(tenantId: string, projectKey: string, patience: Patience): Promise<void> {
    const running = this.runsInFlight.get(tenantId);
    if (running) return running;
    const run = this.run(tenantId, projectKey, patience).finally(() => this.runsInFlight.delete(tenantId));
    this.runsInFlight.set(tenantId, run);
    return run;
  }

  private async run(tenantId: string, projectKey: string, patience: Patience): Promise<void> {
    const at = this.clock.now().toISOString();
    let post: BlogPost | null = null;
    try {
      // Required even when the summary is cached: the digest runs on the workspace's own key or not at all.
      this.connections.assertUsable(tenantId, 'anthropic');
      const posts = await this.recentPosts();
      const { toFile, newestFiled } = this.unfiled(tenantId, posts);
      if (toFile.length === 0) {
        return this.record(tenantId, { at, outcome: 'already_filed', post: posts[0]!, issue: newestFiled });
      }

      let anyCreated = false;
      let issue: { issueKey: string; issueUrl: string } | null = null;
      for (post of toFile) {
        const filed = await this.file(tenantId, projectKey, post, patience);
        anyCreated ||= filed.created;
        issue = filed.issue;
      }
      this.log.info({ tenantId, posts: toFile.map((p) => p.url) }, 'blog digest filed new posts');
      return this.record(tenantId, { at, outcome: anyCreated ? 'filed' : 'already_filed', post, issue });
    } catch (error) {
      const known = error instanceof AppError || error instanceof BlogError || error instanceof SummaryError;
      this.record(tenantId, {
        at,
        outcome: 'failed',
        post,
        issue: null,
        error: known ? error.message : 'Something went wrong on our side. The next check will try again.',
      });
      if (!known) throw error;
      // Logged too: a changed blog layout or a dead model key would otherwise only show on settings cards.
      this.log.warn({ err: error, cause: (error as Error).cause, tenantId, post: post?.url }, 'blog digest check failed');
    }
  }

  /**
   * Posts newer than the newest filed (or published at the same moment), oldest first. A workspace that
   * filed none starts from the newest post rather than the blog's back catalogue.
   */
  private unfiled(
    tenantId: string,
    posts: BlogPost[],
  ): { toFile: BlogPost[]; newestFiled: { issueKey: string; issueUrl: string } | null } {
    const filed = posts.map((post) => this.findings.findFiled(tenantId, digestIdempotencyKey(post)));
    const newestFiledIndex = filed.findIndex((finding) => finding !== undefined);
    if (newestFiledIndex === -1) return { toFile: [posts[0]!], newestFiled: null };

    const watermark = posts[newestFiledIndex]!.publishedAt;
    const toFile = posts.filter(
      (post, index) =>
        !filed[index] && (index < newestFiledIndex || (watermark !== null && post.publishedAt === watermark)),
    );
    return { toFile: toFile.reverse(), newestFiled: filed[0] ?? null };
  }

  private async file(
    tenantId: string,
    projectKey: string,
    post: BlogPost,
    patience: Patience,
  ): Promise<{ issue: { issueKey: string; issueUrl: string } | null; created: boolean }> {
    const summary = await this.summaryOf(tenantId, post);
    const ctx: TenantContext = { tenantId, actor: { type: 'digest' }, allowedProjects: [projectKey] };
    const { input, options } = postToFinding(post, summary, projectKey);

    try {
      const result = await this.withRetries(patience, () => this.findings.create(ctx, input, options));
      return { issue: result.finding, created: result.created };
    } catch (error) {
      // Same key, differently worded summary (new model or prompt): filed before under the earlier wording.
      if (error instanceof AppError && error.code === 'idempotency_key_reused') return { issue: null, created: false };
      throw error;
    }
  }

  private record(
    tenantId: string,
    run: {
      at: string;
      outcome: DigestRunDto['outcome'];
      post: BlogPost | null;
      issue: { issueKey: string; issueUrl: string } | null;
      error?: string;
    },
  ): void {
    this.settings(tenantId).recordRun({
      at: run.at,
      outcome: run.outcome,
      postTitle: run.post?.title ?? null,
      postUrl: run.post?.url ?? null,
      issueKey: run.issue?.issueKey ?? null,
      issueUrl: run.issue?.issueUrl ?? null,
      error: run.error ?? null,
    });
  }

  private recentPosts(): Promise<BlogPost[]> {
    const now = this.clock.now().getTime();
    if (this.recent && now < this.recent.expiresAt) return this.recent.posts;
    // Shared by every caller until it settles.
    const entry = { posts: this.blog.fetchRecentPosts(), expiresAt: Number.POSITIVE_INFINITY };
    this.recent = entry;
    void entry.posts.then(
      () => (entry.expiresAt = this.clock.now().getTime() + POSTS_MAX_AGE_MS),
      () => (entry.expiresAt = this.clock.now().getTime() + FAILED_POSTS_MAX_AGE_MS),
    );
    return entry.posts;
  }

  /** An in-flight request is shared only within a workspace, so none gets another's failure (a rejected key). */
  private summaryOf(tenantId: string, post: BlogPost): Promise<Summary> {
    const { model } = this.config.digest;
    const cached = this.summaries.findSummary(post.url, model, PROMPT_VERSION);
    if (cached) return Promise.resolve(cached);

    const key = `${tenantId}\n${post.url}\n${model}\n${PROMPT_VERSION}`;
    const pending = this.summariesInFlight.get(key);
    if (pending) return pending;
    const summary = this.connections
      .withClient(tenantId, 'anthropic', (anthropic) => summarizePost(anthropic, post))
      .then((written) => {
        this.summaries.saveSummary({
          postUrl: post.url,
          model,
          promptVersion: PROMPT_VERSION,
          summary: written.text,
          writtenBy: written.model,
          now: this.clock.now().toISOString(),
        });
        return written;
      })
      .finally(() => this.summariesInFlight.delete(key));
    this.summariesInFlight.set(key, summary);
    return summary;
  }

  /** Safe to retry because of the idempotency key. Never sooner than the tracker's Retry-After. */
  private async withRetries<T>(patience: Patience, attempt: () => Promise<T>): Promise<T> {
    for (let retry = 0; ; retry++) {
      try {
        return await attempt();
      } catch (error) {
        const backoff = patience.backoffMs[retry];
        if (backoff === undefined || !(error instanceof AppError) || !PASSING_FAILURES.has(error.code)) throw error;
        const wait = Math.max(backoff, Number(error.headers?.['retry-after'] ?? 0) * 1000);
        if (wait > patience.maxWaitMs) throw error;
        await this.clock.sleep(wait);
      }
    }
  }
}
