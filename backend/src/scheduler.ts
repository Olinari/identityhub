import type { FastifyInstance } from 'fastify';

export interface ScheduledTask {
  name: string;
  everyMs: number;
  run: () => Promise<void>;
}

/** In-process: several servers would need a database lock or an external scheduler. */
export function scheduleTask(app: FastifyInstance, task: ScheduledTask): void {
  let timer: NodeJS.Timeout | undefined;
  let running = false;
  app.addHook('onReady', async () => {
    timer = setInterval(() => {
      if (running) return;
      running = true;
      task
        .run()
        .catch((error: unknown) => app.log.error({ err: error }, `scheduled ${task.name} failed`))
        .finally(() => {
          running = false;
        });
    }, task.everyMs);
    timer.unref();
  });
  app.addHook('onClose', async () => clearInterval(timer));
}
