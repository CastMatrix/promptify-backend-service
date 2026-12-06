import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { Session } from '@/modules/auth/domain/entities/session';

export interface SessionRepository {
  findById(id: string, ctx?: PersistenceContext): Promise<Session | null>;
  findByIdForUpdate(id: string, ctx: PersistenceContext): Promise<Session | null>;
  save(session: Session, ctx?: PersistenceContext): Promise<void>;
  revoke(id: string, reason: string, now: Date, ctx?: PersistenceContext): Promise<void>;
  revokeAllForUser(
    userId: string,
    reason: string,
    now: Date,
    ctx?: PersistenceContext,
  ): Promise<void>;
}
