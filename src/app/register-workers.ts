import type { Worker } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';
import type { Sequelize } from 'sequelize';
import type { AppConfig } from '@/config/env';
import { createBullRedis } from '@/config/redis';
import { RedisIdempotencyStore } from '@/shared/infrastructure/cache/redis-idempotency-store';
import { createWorker } from '@/shared/infrastructure/queue/worker-factory';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import { processEmailNotification, type EmailJobData } from '@/jobs/process-email-notification';
import {
  processHomeCleanup,
  type HomeCleanupDeps,
  type HomeCleanupJobData,
} from '@/jobs/process-home-cleanup';
import { EMAIL_NOTIFICATIONS_QUEUE } from '@/queues/email-notifications.queue';
import { HOME_CLEANUP_QUEUE } from '@/queues/home-cleanup.queue';
import { SequelizeCoupleRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-couple.repository';
import { SequelizeLocationRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-location.repository';
import { SequelizeBatteryRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-battery.repository';
import { SequelizeChatRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-chat.repository';
import { SequelizeVinylRepository } from '@/modules/vinyl/infrastructure/persistence/repositories/sequelize-vinyl.repository';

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

export function startWorkers(
  config: AppConfig,
  logger: Logger,
  deps?: { sequelize: Sequelize; storage: ObjectStorage | null },
): RunningWorkers {
  if (!config.workersEnabled) {
    return { close: async () => undefined };
  }

  const connection = createBullRedis(config);
  connection.on('error', (error: Error) => {
    logger.error({ err: error }, 'worker redis error');
  });
  const store = new RedisIdempotencyStore(connection);
  const workers: Worker[] = [];
  workers.push(
    createWorker<EmailJobData>(
      EMAIL_NOTIFICATIONS_QUEUE,
      async (job) =>
        withTimeout(processEmailNotification(job.data, store, logger), config.bullmq.jobTimeoutMs),
      connection,
      logger,
      config.bullmq.concurrency,
    ),
  );
  if (deps) {
    const cleanupDeps: HomeCleanupDeps = {
      couples: new SequelizeCoupleRepository(deps.sequelize),
      locations: new SequelizeLocationRepository(deps.sequelize),
      batteries: new SequelizeBatteryRepository(deps.sequelize),
      chats: new SequelizeChatRepository(deps.sequelize),
      vinyl: new SequelizeVinylRepository(deps.sequelize),
      storage: deps.storage,
    };
    workers.push(
      createWorker<HomeCleanupJobData>(
        HOME_CLEANUP_QUEUE,
        async (job) =>
          withTimeout(
            processHomeCleanup(job.data, cleanupDeps, logger),
            config.bullmq.jobTimeoutMs,
          ),
        connection,
        logger,
        config.bullmq.concurrency,
      ),
    );
  }

  return {
    close: async () => {
      await Promise.all(workers.map((worker) => worker.close()));
      await safeQuit(connection);
    },
  };
}
