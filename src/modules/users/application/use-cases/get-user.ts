import { AuthorizationError, NotFoundError } from '@/shared/errors/app-error';
import { PERMISSIONS } from '@/shared/constants/auth';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { toUserDto, type UserDto } from '@/modules/users/application/dto/user.dto';

export class GetUser {
  constructor(private readonly users: UserRepository) {}

  async execute(input: {
    actorId: string;
    permissions: ReadonlySet<string>;
    userId: string;
  }): Promise<UserDto> {
    const isSelf = input.actorId === input.userId;
    if (!isSelf && !input.permissions.has(PERMISSIONS.USERS_READ)) {
      throw new AuthorizationError();
    }
    const user = await this.users.findById(input.userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return toUserDto(user, user.roles);
  }
}
