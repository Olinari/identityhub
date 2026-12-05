import type { Clock } from '../../infrastructure/clock';

const TTL_MS = 5 * 60 * 1000;

/** Shared across requests, so each create doesn't first ask Jira which issue types a project has. */
export class IssueTypeCache {
  private readonly entries = new Map<string, { id: string; expiresAt: number }>();

  constructor(private readonly clock: Clock) {}

  async get(key: string, load: () => Promise<string>): Promise<string> {
    const nowMs = this.clock.now().getTime();
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > nowMs) return cached.id;
    const id = await load();
    this.entries.set(key, { id, expiresAt: nowMs + TTL_MS });
    return id;
  }
}
