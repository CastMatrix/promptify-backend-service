import type { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';
import type { AppConfig } from '@/config/env';
import { createBullRedis } from '@/config/redis';
import { RedisIdempotencyStore } from '@/shared/infrastructure/cache/redis-idempotency-store';
import { createWorker } from '@/shared/infrastructure/queue/worker-factory';
import { processEmailNotification, type EmailJobData } from '@/jobs/process-email-notification';
import { EMAIL_NOTIFICATIONS_QUEUE } from '@/queues/email-notifications.queue';

export interface RunningWorkers {
  close: () => Promise<void>;
}

async function withTimeout<T>(work: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('Background job timed out')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

async function safeQuit(client: Redis): Promise<void> {
  try {
    if (client.status === 'end' || client.status === 'close') {
      return;
    }
    await client.quit();
  } catch {
    client.disconnect();
  }
}

export function startWorkers(config: AppConfig, logger: Logger): RunningWorkers {
  if (!config.workersEnabled) {
    return { close: async () => undefined };
  }

  const connection = createBullRedis(config);
  connection.on('error', (error: Error) => {
    logger.error({ err: error }, 'worker redis error');
  });
  const store = new RedisIdempotencyStore(connection);
  const worker: Worker<EmailJobData> = createWorker(
    EMAIL_NOTIFICATIONS_QUEUE,
    async (job) =>
      withTimeout(processEmailNotification(job.data, store, logger), config.bullmq.jobTimeoutMs),
    connection,
    logger,
    config.bullmq.concurrency,
  );

  return {
    close: async () => {
      await worker.close();
      await safeQuit(connection);
    },
  };
}
