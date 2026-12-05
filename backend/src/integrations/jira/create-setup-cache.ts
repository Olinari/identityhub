import type { Clock } from '../../infrastructure/clock';

const TTL_MS = 5 * 60 * 1000;

/** How tickets are created in a project: the issue type, and the priorities its create screen accepts. */
export interface CreateSetup {
  issueTypeId: string;
  /** Null when the create screen has no priority field. */
  priorities: string[] | null;
}

/** Shared across requests, so each create doesn't first ask Jira how the project creates issues. */
export class CreateSetupCache {
  private readonly entries = new Map<string, { setup: CreateSetup; expiresAt: number }>();

  constructor(private readonly clock: Clock) {}

  async get(key: string, load: () => Promise<CreateSetup>): Promise<CreateSetup> {
    const nowMs = this.clock.now().getTime();
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > nowMs) return cached.setup;
    const setup = await load();
    this.entries.set(key, { setup, expiresAt: nowMs + TTL_MS });
    return setup;
  }
}
