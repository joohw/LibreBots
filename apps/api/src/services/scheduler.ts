import type { Logger } from 'pino';
import type { BotOrchestrator } from './orchestrator';
import type { ScheduledClaim } from './scheduled-jobs';

export function startScheduler(orchestrator: BotOrchestrator, logger: Logger) {
  const jobs = orchestrator.scheduledJobs;
  const active = new Set<Promise<void>>();
  let polling: Promise<void> | undefined;
  let stopped = false;

  async function execute(run: ScheduledClaim) {
    const heartbeat = setInterval(() => {
      void jobs.renew(run).catch((err) => logger.warn({ err, runId: run.id }, 'Scheduled claim renewal failed'));
    }, 15_000);
    try {
      if (run.agentStatus === 'running') {
        await jobs.saveResult(run, await orchestrator.runScheduledTurn(run));
      } else {
        await orchestrator.deliverScheduledTurn(run);
      }
    } catch (error) {
      logger.warn({ err: error, runId: run.id, phase: run.agentStatus }, 'Scheduled run attempt failed');
      await jobs.recordFailure(run, error);
    } finally {
      clearInterval(heartbeat);
    }
  }

  async function poll() {
    await jobs.enqueueDue();
    while (!stopped && active.size < 4) {
      const run = await jobs.claim();
      if (!run) break;
      const task = execute(run)
        .catch((err) => logger.error({ err, runId: run.id }, 'Scheduled run could not be settled'))
        .finally(() => { active.delete(task); });
      active.add(task);
    }
  }

  function tick() {
    if (polling || stopped) return;
    polling = poll().catch((err) => logger.error({ err }, 'Scheduler poll failed'))
      .finally(() => { polling = undefined; });
  }
  const timer = setInterval(tick, 1000);
  tick();

  return async () => {
    stopped = true;
    clearInterval(timer);
    await polling;
    await Promise.all(active);
  };
}
