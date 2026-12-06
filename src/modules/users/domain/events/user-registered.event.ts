import type { DomainEvent } from '@/shared/domain/domain-event';

export class UserRegisteredEvent implements DomainEvent {
  readonly eventName = 'user.registered';
  readonly occurredAt: Date;

  constructor(
    readonly userId: string,
    readonly email: string,
    occurredAt = new Date(),
  ) {
    this.occurredAt = occurredAt;
  }
}
