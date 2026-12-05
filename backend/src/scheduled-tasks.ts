import type { Config } from './config';
import type { Services } from './services/build-services';
import type { ScheduledTask } from './scheduler';
import { DIGEST_TICK_MS } from './services/digest/digest-service';

export function scheduledTasks(services: Services, config: Config): ScheduledTask[] {
  const tasks: ScheduledTask[] = [];
  if (config.digest.intervalMs > 0) {
    tasks.push({ name: 'blog digest', everyMs: DIGEST_TICK_MS, run: () => services.digest.runDue() });
  }
  return tasks;
}
