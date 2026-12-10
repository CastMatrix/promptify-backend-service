import type { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';
import type { AppConfig } from '@/config/env';
import { createQueue } from '@/shared/infrastructure/queue/worker-factory';
import type { HomeCleanupJobData } from '@/jobs/process-home-cleanup';

export const HOME_CLEANUP_QUEUE = 'home-cleanup';

/**
 * Enqueues the purge of a dissolved home's shared data. The job id is the
 * home id, so repeated unlink attempts (or retries) converge on one job.
 * Enqueue failures are logged, never thrown — the unlink itself has
 * already committed and must not fail because the queue hiccuped.
 */
export class HomeCleanupQueue {
  readonly queue: Queue<HomeCleanupJobData>;

  constructor(
    connection: Redis,
    config: AppConfig,
    private readonly logger: Logger,
  ) {
    this.queue = createQueue<HomeCleanupJobData>(HOME_CLEANUP_QUEUE, connection, {
      attempts: config.bullmq.attempts,
      backoff: { type: 'exponential', delay: config.bullmq.backoffMs },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    });
  }

  async enqueueCleanup(data: HomeCleanupJobData): Promise<void> {
    try {
      await this.queue.add('home-cleanup', data, { jobId: `home-cleanup-${data.homeId}` });
    } catch (error) {
      this.logger.error({ err: error, homeId: data.homeId }, 'failed to enqueue home cleanup');
    }
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}
