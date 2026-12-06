import type { Logger } from 'pino';
import type { DomainEvent } from '@/shared/domain/domain-event';

export interface IntegrationEventHandler {
  handle(event: DomainEvent): Promise<void>;
}

export interface EventDispatcher {
  register(eventName: string, handler: IntegrationEventHandler): void;
  dispatch(event: DomainEvent): Promise<void>;
}

export class InProcessEventDispatcher implements EventDispatcher {
  private readonly handlers = new Map<string, IntegrationEventHandler[]>();

  constructor(private readonly logger: Logger) {}

  register(eventName: string, handler: IntegrationEventHandler): void {
    const current = this.handlers.get(eventName) ?? [];
    current.push(handler);
    this.handlers.set(eventName, current);
  }

  async dispatch(event: DomainEvent): Promise<void> {
    const handlers = this.handlers.get(event.eventName) ?? [];
    for (const handler of handlers) {
      try {
        await handler.handle(event);
      } catch (error) {
        this.logger.error({ err: error, eventName: event.eventName }, 'event handler failed');
      }
    }
  }
}
