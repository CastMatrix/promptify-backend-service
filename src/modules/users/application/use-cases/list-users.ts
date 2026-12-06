import type { Paginated } from '@/shared/application/services/pagination';
import type {
  UserRepository,
  ListUsersCriteria,
} from '@/modules/users/domain/repositories/user-repository';
import { toUserDto, type UserDto } from '@/modules/users/application/dto/user.dto';

export class ListUsers {
  constructor(private readonly users: UserRepository) {}

  async execute(criteria: ListUsersCriteria): Promise<Paginated<UserDto>> {
    const page = await this.users.list(criteria);
    return {
      items: page.items.map((user) => toUserDto(user, user.roles)),
      pagination: page.pagination,
    };
  }
}
