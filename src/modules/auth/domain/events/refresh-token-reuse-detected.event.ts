import type { DomainEvent } from '@/shared/domain/domain-event';

export class RefreshTokenReuseDetectedEvent implements DomainEvent {
  readonly eventName = 'auth.refresh_token_reuse_detected';
  readonly occurredAt: Date;

  constructor(
    readonly userId: string,
    readonly sessionId: string,
    occurredAt = new Date(),
  ) {
    this.occurredAt = occurredAt;
  }
}
