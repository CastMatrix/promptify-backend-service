import type { Request, Response } from 'express';
import { AuthenticationError } from '@/shared/errors/app-error';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import type {
  AssignRole,
  ListPermissions,
  ListRoles,
  RemoveRole,
} from '@/modules/roles/application/use-cases/manage-roles';
import type {
  AssignRoleBody,
  RoleUserParams,
  UserRoleParams,
} from '@/modules/roles/presentation/validators/role.validators';

export class RoleController {
  constructor(
    private readonly dependencies: {
      listRoles: ListRoles;
      listPermissions: ListPermissions;
      assignRole: AssignRole;
      removeRole: RemoveRole;
    },
  ) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    const roles = await this.dependencies.listRoles.execute();
    sendSuccess(res, { message: 'Roles fetched successfully', data: roles });
  };

  permissions = async (_req: Request, res: Response): Promise<void> => {
    const permissions = await this.dependencies.listPermissions.execute();
    sendSuccess(res, { message: 'Permissions fetched successfully', data: permissions });
  };

  assign = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as RoleUserParams;
    const body = req.validated?.body as AssignRoleBody;
    const role = await this.dependencies.assignRole.execute({
      actorPermissions: auth.permissions,
      userId: params.id,
      roleName: body.role,
    });
    sendSuccess(res, { status: 201, message: 'Role assigned successfully', data: role });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const params = req.validated?.params as UserRoleParams;
    await this.dependencies.removeRole.execute({ userId: params.id, roleId: params.roleId });
    sendSuccess(res, { message: 'Role removed successfully', data: null });
  };

  private requireAuth(req: Request): NonNullable<Request['auth']> {
    if (!req.auth) {
      throw new AuthenticationError('Authentication required');
    }
    return req.auth;
  }
}
