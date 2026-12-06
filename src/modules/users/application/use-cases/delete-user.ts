import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import { AuthorizationError, ConflictError, NotFoundError } from '@/shared/errors/app-error';
import { ROLE_ADMIN } from '@/shared/constants/auth';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { RoleRepository } from '@/modules/roles/domain/repositories/role-repository';
import type { SessionTerminator } from '@/modules/users/application/interfaces/session-terminator';

export class DeleteUser {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      users: UserRepository;
      roles: RoleRepository;
      sessions: SessionTerminator;
      invalidateAccess: (userId: string) => Promise<void>;
    },
  ) {}

  async execute(input: { actorId: string; userId: string }): Promise<void> {
    if (input.actorId === input.userId) {
      throw new AuthorizationError('You cannot delete your own account with this endpoint');
    }

    await this.dependencies.unitOfWork.execute(async (ctx) => {
      const user = await this.dependencies.users.findById(input.userId, ctx);
      if (!user) {
        throw new NotFoundError('User not found');
      }
      const profile = await this.dependencies.roles.getAccessProfile(user.id, ctx);
      if (profile.roles.includes(ROLE_ADMIN)) {
        const adminCount = await this.dependencies.roles.countUsersWithRoleName(ROLE_ADMIN, ctx);
        if (adminCount <= 1) {
          throw new ConflictError('Cannot delete the last administrator');
        }
      }
      const now = new Date();
      user.softDelete(now);
      await this.dependencies.users.save(user, ctx);
      await this.dependencies.sessions.revokeAllForUser(user.id, 'account_deleted', now, ctx);
    });

    await this.dependencies.invalidateAccess(input.userId);
  }
}
