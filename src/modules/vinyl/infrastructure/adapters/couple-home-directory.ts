import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import { partnerIdOf } from '@/modules/couples/domain/types';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { HomeDirectory, HomeMembership } from '@/modules/vinyl/application/ports';

/** Reads the caller's couple home from the couples module. Records always belong to a home. */
export class CoupleHomeDirectory implements HomeDirectory {
  constructor(
    private readonly couples: CoupleRepository,
    private readonly users: UserRepository,
  ) {}

  async membershipFor(userId: string): Promise<HomeMembership | null> {
    const home = await this.couples.findActiveForUser(userId);
    if (!home) {
      return null;
    }
    return {
      homeId: home.id,
      linked: home.status === 'linked',
      partnerId: home.status === 'linked' ? partnerIdOf(home, userId) : null,
    };
  }

  async displayName(userId: string): Promise<string | null> {
    const user = await this.users.findById(userId);
    return user ? user.displayName : null;
  }

  async locale(userId: string): Promise<string | null> {
    const user = await this.users.findById(userId);
    return user ? user.locale : null;
  }
}
