import { NotFoundError } from '@/shared/errors/app-error';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { RoleRepository } from '@/modules/roles/domain/repositories/role-repository';
import { toCurrentUserDto, type CurrentUserDto } from '@/modules/users/application/dto/user.dto';

export class GetCurrentUser {
  constructor(
    private readonly dependencies: {
      users: UserRepository;
      roles: RoleRepository;
    },
  ) {}

  async execute(userId: string): Promise<CurrentUserDto> {
    const user = await this.dependencies.users.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    user.ensureCanAuthenticate();
    const profile = await this.dependencies.roles.getAccessProfile(user.id);
    return toCurrentUserDto(user, profile);
  }
}
