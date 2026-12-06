import { Router } from 'express';
import type { RequestHandler } from 'express';
import { PERMISSIONS } from '@/shared/constants/auth';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';
import { authorizePermissions } from '@/shared/presentation/middleware/authorize';
import { validate } from '@/shared/presentation/middleware/validate';
import type { UserController } from '@/modules/users/presentation/controllers/user.controller';
import {
  listUsersQuerySchema,
  updateUserBodySchema,
  userIdParamsSchema,
} from '@/modules/users/presentation/validators/user.validators';

export function createUserRouter(input: {
  controller: UserController;
  authenticate: RequestHandler;
}): Router {
  const router = Router();
  router.use(input.authenticate);
  router.get(
    '/',
    authorizePermissions(PERMISSIONS.USERS_READ),
    validate({ query: listUsersQuerySchema }),
    asyncHandler(input.controller.list),
  );
  router.get('/:id', validate({ params: userIdParamsSchema }), asyncHandler(input.controller.get));
  router.patch(
    '/:id',
    validate({ params: userIdParamsSchema, body: updateUserBodySchema }),
    asyncHandler(input.controller.update),
  );
  router.delete(
    '/:id',
    authorizePermissions(PERMISSIONS.USERS_DELETE),
    validate({ params: userIdParamsSchema }),
    asyncHandler(input.controller.remove),
  );
  return router;
}
