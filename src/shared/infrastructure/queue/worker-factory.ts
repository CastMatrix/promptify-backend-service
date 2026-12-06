import { Queue, Worker, type Processor, type JobsOptions } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';

export function createQueue<T>(
  name: string,
  connection: Redis,
  defaultJobOptions: JobsOptions,
): Queue<T> {
  return new Queue<T>(name, {
    connection,
    defaultJobOptions,
  });
}

export function createWorker<T>(
  name: string,
  processor: Processor<T>,
  connection: Redis,
  logger: Logger,
  concurrency: number,
): Worker<T> {
  const worker = new Worker<T>(name, processor, {
    connection,
    concurrency,
  });

  worker.on('failed', (job, error) => {
    logger.error(
      { err: error, jobId: job?.id, queue: name, attemptsMade: job?.attemptsMade },
      'background job failed',
    );
  });
  worker.on('error', (error) => {
    logger.error({ err: error, queue: name }, 'background worker error');
  });

  return worker;
}
