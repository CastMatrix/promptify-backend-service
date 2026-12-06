import { Entity } from '@/shared/domain/entity';

export class RefreshToken extends Entity<string> {
  readonly sessionId: string;
  readonly userId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  private revokedAt: Date | null;
  private replacedById: string | null;

  private constructor(input: {
    id: string;
    sessionId: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    super(input.id, input.createdAt, input.updatedAt);
    this.sessionId = input.sessionId;
    this.userId = input.userId;
    this.tokenHash = input.tokenHash;
    this.expiresAt = input.expiresAt;
    this.revokedAt = input.revokedAt;
    this.replacedById = input.replacedById;
  }

  static issue(input: {
    id: string;
    sessionId: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    now?: Date;
  }): RefreshToken {
    const now = input.now ?? new Date();
    return new RefreshToken({
      id: input.id,
      sessionId: input.sessionId,
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
      revokedAt: null,
      replacedById: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(input: {
    id: string;
    sessionId: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    revokedAt: Date | null;
    replacedById: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): RefreshToken {
    return new RefreshToken(input);
  }

  get revoked(): Date | null {
    return this.revokedAt;
  }

  get replacedBy(): string | null {
    return this.replacedById;
  }
}
