import { Entity } from '@/shared/domain/entity';

export class Session extends Entity<string> {
  readonly userId: string;
  private revokedAt: Date | null;
  private revokedReason: string | null;
  readonly expiresAt: Date;
  readonly userAgent: string | null;
  readonly ipAddress: string | null;
  private lastUsedAt: Date;

  private constructor(input: {
    id: string;
    userId: string;
    revokedAt: Date | null;
    revokedReason: string | null;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
    lastUsedAt: Date;
    createdAt: Date;
    updatedAt: Date;
  }) {
    super(input.id, input.createdAt, input.updatedAt);
    this.userId = input.userId;
    this.revokedAt = input.revokedAt;
    this.revokedReason = input.revokedReason;
    this.expiresAt = input.expiresAt;
    this.userAgent = input.userAgent;
    this.ipAddress = input.ipAddress;
    this.lastUsedAt = input.lastUsedAt;
  }

  static open(input: {
    id: string;
    userId: string;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
    now?: Date;
  }): Session {
    const now = input.now ?? new Date();
    return new Session({
      id: input.id,
      userId: input.userId,
      revokedAt: null,
      revokedReason: null,
      expiresAt: input.expiresAt,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
      lastUsedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(input: {
    id: string;
    userId: string;
    revokedAt: Date | null;
    revokedReason: string | null;
    expiresAt: Date;
    userAgent: string | null;
    ipAddress: string | null;
    lastUsedAt: Date;
    createdAt: Date;
    updatedAt: Date;
  }): Session {
    return new Session(input);
  }

  isActive(now: Date): boolean {
    return this.revokedAt === null && this.expiresAt.getTime() > now.getTime();
  }

  markUsed(now: Date): void {
    this.lastUsedAt = now;
    this.touch(now);
  }

  get revoked(): Date | null {
    return this.revokedAt;
  }

  get reason(): string | null {
    return this.revokedReason;
  }

  get lastUsed(): Date {
    return this.lastUsedAt;
  }
}
