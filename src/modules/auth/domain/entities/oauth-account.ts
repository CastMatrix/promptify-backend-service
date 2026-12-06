import { Entity } from '@/shared/domain/entity';

export class OAuthAccount extends Entity<string> {
  readonly userId: string;
  readonly provider: string;
  readonly providerUserId: string;
  readonly email: string | null;

  private constructor(input: {
    id: string;
    userId: string;
    provider: string;
    providerUserId: string;
    email: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    super(input.id, input.createdAt, input.updatedAt);
    this.userId = input.userId;
    this.provider = input.provider;
    this.providerUserId = input.providerUserId;
    this.email = input.email;
  }

  static link(input: {
    id: string;
    userId: string;
    provider: string;
    providerUserId: string;
    email: string | null;
    now?: Date;
  }): OAuthAccount {
    const now = input.now ?? new Date();
    return new OAuthAccount({
      id: input.id,
      userId: input.userId,
      provider: input.provider,
      providerUserId: input.providerUserId,
      email: input.email,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(input: {
    id: string;
    userId: string;
    provider: string;
    providerUserId: string;
    email: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): OAuthAccount {
    return new OAuthAccount(input);
  }
}
