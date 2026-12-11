import type { Request, Response } from 'express';
import { AuthenticationError } from '@/shared/errors/app-error';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import type { ListUsers } from '@/modules/users/application/use-cases/list-users';
import type { GetUser } from '@/modules/users/application/use-cases/get-user';
import type { UpdateUser } from '@/modules/users/application/use-cases/update-user';
import type { DeleteUser } from '@/modules/users/application/use-cases/delete-user';
import type {
  ListUsersQuery,
  UpdateUserBody,
  UserIdParams,
} from '@/modules/users/presentation/validators/user.validators';

export class UserController {
  constructor(
    private readonly dependencies: {
      listUsers: ListUsers;
      getUser: GetUser;
      updateUser: UpdateUser;
      deleteUser: DeleteUser;
    },
  ) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const query = req.validated?.query as ListUsersQuery;
    const page = await this.dependencies.listUsers.execute(query);
    sendSuccess(res, {
      message: 'Users fetched successfully',
      data: page.items,
      pagination: page.pagination,
    });
  };

  get = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as UserIdParams;
    const user = await this.dependencies.getUser.execute({
      actorId: auth.userId,
      permissions: auth.permissions,
      userId: params.id,
    });
    sendSuccess(res, { message: 'User fetched successfully', data: user });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as UserIdParams;
    const body = req.validated?.body as UpdateUserBody;
    const user = await this.dependencies.updateUser.execute({
      actorId: auth.userId,
      permissions: auth.permissions,
      userId: params.id,
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.avatarKey !== undefined ? { avatarKey: body.avatarKey } : {}),
      ...(body.locale !== undefined ? { locale: body.locale } : {}),
    });
    sendSuccess(res, { message: 'User updated successfully', data: user });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as UserIdParams;
    await this.dependencies.deleteUser.execute({ actorId: auth.userId, userId: params.id });
    sendSuccess(res, { message: 'User deleted successfully', data: null });
  };

  private requireAuth(req: Request): NonNullable<Request['auth']> {
    if (!req.auth) {
      throw new AuthenticationError('Authentication required');
    }
    return req.auth;
  }
}
