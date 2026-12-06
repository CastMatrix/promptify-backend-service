import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { OAuthAccount } from '@/modules/auth/domain/entities/oauth-account';

export interface OAuthAccountRepository {
  findByProvider(
    provider: string,
    providerUserId: string,
    ctx?: PersistenceContext,
  ): Promise<OAuthAccount | null>;
  findByUserAndProvider(
    userId: string,
    provider: string,
    ctx?: PersistenceContext,
  ): Promise<OAuthAccount | null>;
  save(account: OAuthAccount, ctx?: PersistenceContext): Promise<void>;
}
