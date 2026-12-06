import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import { AuthorizationError, ConflictError, NotFoundError } from '@/shared/errors/app-error';
import { ROLE_ADMIN } from '@/shared/constants/auth';
import type {
  RoleRepository,
  RoleRecord,
} from '@/modules/roles/domain/repositories/role-repository';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { AuthorizationService } from '@/modules/roles/application/services/authorization.service';

export interface RoleDto {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}

function toRoleDto(role: RoleRecord): RoleDto {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    isSystem: role.isSystem,
    permissions: [...role.permissions],
  };
}

export class ListRoles {
  constructor(private readonly roles: RoleRepository) {}

  async execute(): Promise<RoleDto[]> {
    const roles = await this.roles.list();
    return roles.map(toRoleDto);
  }
}

export class ListPermissions {
  constructor(private readonly roles: RoleRepository) {}

  async execute(): Promise<Array<{ id: string; name: string; description: string }>> {
    return this.roles.listPermissions();
  }
}

export class AssignRole {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      roles: RoleRepository;
      users: UserRepository;
      authorization: AuthorizationService;
    },
  ) {}

  async execute(input: {
    actorPermissions: ReadonlySet<string>;
    userId: string;
    roleName: string;
  }): Promise<RoleDto> {
    const role = await this.dependencies.roles.findByName(input.roleName);
    if (!role) {
      throw new NotFoundError('Role not found');
    }
    const user = await this.dependencies.users.findById(input.userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    const rolePermissions = await this.dependencies.roles.listPermissionNames(role.id);
    const missing = rolePermissions.filter((permission) => !input.actorPermissions.has(permission));
    if (missing.length > 0) {
      throw new AuthorizationError('Cannot assign a role with permissions you do not have');
    }

    await this.dependencies.unitOfWork.execute(async (ctx) => {
      await this.dependencies.roles.assign(user.id, role.id, ctx);
    });
    await this.dependencies.authorization.invalidate(user.id);
    return toRoleDto(role);
  }
}

export class RemoveRole {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      roles: RoleRepository;
      users: UserRepository;
      authorization: AuthorizationService;
    },
  ) {}

  async execute(input: { userId: string; roleId: string }): Promise<void> {
    const user = await this.dependencies.users.findById(input.userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }

    await this.dependencies.unitOfWork.execute(async (ctx) => {
      const roles = await this.dependencies.roles.list(ctx);
      const role = roles.find((item) => item.id === input.roleId);
      if (!role) {
        throw new NotFoundError('Role not found');
      }
      if (role.name === ROLE_ADMIN) {
        const count = await this.dependencies.roles.countUsersWithRoleName(ROLE_ADMIN, ctx);
        if (count <= 1 && user.roles.includes(ROLE_ADMIN)) {
          throw new ConflictError('Cannot remove the last administrator');
        }
      }
      const removed = await this.dependencies.roles.remove(user.id, role.id, ctx);
      if (!removed) {
        throw new NotFoundError('User does not have this role');
      }
    });
    await this.dependencies.authorization.invalidate(user.id);
  }
}
