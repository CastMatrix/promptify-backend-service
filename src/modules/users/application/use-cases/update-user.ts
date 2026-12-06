import { AuthorizationError, NotFoundError } from '@/shared/errors/app-error';
import { PERMISSIONS } from '@/shared/constants/auth';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { toUserDto, type UserDto } from '@/modules/users/application/dto/user.dto';

export class UpdateUser {
  constructor(private readonly users: UserRepository) {}

  async execute(input: {
    actorId: string;
    permissions: ReadonlySet<string>;
    userId: string;
    name: string;
  }): Promise<UserDto> {
    const isSelf = input.actorId === input.userId;
    if (!isSelf && !input.permissions.has(PERMISSIONS.USERS_UPDATE)) {
      throw new AuthorizationError();
    }
    const user = await this.users.findById(input.userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    user.rename(input.name);
    await this.users.save(user);
    return toUserDto(user, user.roles);
  }
}
