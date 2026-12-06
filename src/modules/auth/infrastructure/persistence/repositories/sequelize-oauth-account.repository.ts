import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import { OAuthAccount } from '@/modules/auth/domain/entities/oauth-account';
import type { OAuthAccountRepository } from '@/modules/auth/domain/repositories/oauth-account-repository';
import { OAuthAccountModel } from '@/modules/auth/infrastructure/persistence/models/auth.model';

function toDomain(row: OAuthAccountModel): OAuthAccount {
  return OAuthAccount.reconstitute({
    id: row.id,
    userId: row.userId,
    provider: row.provider,
    providerUserId: row.providerUserId,
    email: row.email,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export class SequelizeOAuthAccountRepository implements OAuthAccountRepository {
  async findByProvider(
    provider: string,
    providerUserId: string,
    ctx?: PersistenceContext,
  ): Promise<OAuthAccount | null> {
    const row = await OAuthAccountModel.findOne({
      where: { provider, providerUserId },
      transaction: unwrapTransaction(ctx),
    });
    return row ? toDomain(row) : null;
  }

  async findByUserAndProvider(
    userId: string,
    provider: string,
    ctx?: PersistenceContext,
  ): Promise<OAuthAccount | null> {
    const row = await OAuthAccountModel.findOne({
      where: { userId, provider },
      transaction: unwrapTransaction(ctx),
    });
    return row ? toDomain(row) : null;
  }

  async save(account: OAuthAccount, ctx?: PersistenceContext): Promise<void> {
    await OAuthAccountModel.create(
      {
        id: account.id,
        userId: account.userId,
        provider: account.provider,
        providerUserId: account.providerUserId,
        email: account.email,
        createdAt: account.createdAt,
        updatedAt: account.updatedAt,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }
}
