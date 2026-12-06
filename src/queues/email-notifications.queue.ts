import type { Queue } from 'bullmq';
import type { Redis } from 'ioredis';
import type { Logger } from 'pino';
import type { AppConfig } from '@/config/env';
import type { DomainEvent } from '@/shared/domain/domain-event';
import type { IntegrationEventHandler } from '@/events/event-dispatcher';
import { createQueue } from '@/shared/infrastructure/queue/worker-factory';
import type { EmailJobData } from '@/jobs/process-email-notification';
import { UserRegisteredEvent } from '@/modules/users/domain/events/user-registered.event';

export const EMAIL_NOTIFICATIONS_QUEUE = 'email-notifications';

export class EmailNotificationQueue implements IntegrationEventHandler {
  readonly queue: Queue<EmailJobData>;

  constructor(
    connection: Redis,
    config: AppConfig,
    private readonly logger: Logger,
  ) {
    this.queue = createQueue<EmailJobData>(EMAIL_NOTIFICATIONS_QUEUE, connection, {
      attempts: config.bullmq.attempts,
      backoff: { type: 'exponential', delay: config.bullmq.backoffMs },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    });
  }

  async handle(event: DomainEvent): Promise<void> {
    if (!(event instanceof UserRegisteredEvent)) {
      return;
    }
    await this.enqueue({
      type: 'welcome',
      userId: event.userId,
      to: event.email,
      idempotencyKey: `welcome-email-${event.userId}`,
    });
  }

  async enqueue(data: EmailJobData): Promise<void> {
    try {
      await this.queue.add(data.type, data, { jobId: data.idempotencyKey });
    } catch (error) {
      this.logger.error(
        { err: error, userId: data.userId, type: data.type },
        'failed to enqueue email notification',
      );
    }
  }

  async health(): Promise<'up' | 'down'> {
    try {
      const client = (await this.queue.client) as unknown as { ping: () => Promise<string> };
      const pong = await client.ping();
      return pong === 'PONG' ? 'up' : 'down';
    } catch (error) {
      this.logger.error({ err: error }, 'email queue health check failed');
      return 'down';
    }
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}
