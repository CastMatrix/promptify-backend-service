import type { Logger } from 'pino';

export interface EmailJobData {
  type: 'welcome';
  userId: string;
  to: string;
  idempotencyKey: string;
}

export interface IdempotencyStore {
  acquire(key: string, ttlSeconds: number): Promise<boolean>;
  release(key: string): Promise<void>;
}

export async function processEmailNotification(
  job: EmailJobData,
  store: IdempotencyStore,
  logger: Logger,
): Promise<void> {
  const key = `idemp:email:${job.idempotencyKey}`;
  const acquired = await store.acquire(key, 7 * 24 * 60 * 60);
  if (!acquired) {
    logger.info({ userId: job.userId, type: job.type }, 'duplicate email notification skipped');
    return;
  }

  try {
    if (job.type !== 'welcome') {
      throw new Error(`Unsupported email notification type: ${String(job.type)}`);
    }
    logger.info({ userId: job.userId, type: job.type }, 'email notification processed');
  } catch (error) {
    await store.release(key);
    throw error;
  }
}
