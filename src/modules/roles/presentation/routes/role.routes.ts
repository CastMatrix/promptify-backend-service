import { Router } from 'express';
import type { RequestHandler } from 'express';
import { PERMISSIONS } from '@/shared/constants/auth';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';
import { authorizePermissions } from '@/shared/presentation/middleware/authorize';
import { validate } from '@/shared/presentation/middleware/validate';
import type { RoleController } from '@/modules/roles/presentation/controllers/role.controller';
import {
  assignRoleBodySchema,
  userIdParamsSchema,
  userRoleParamsSchema,
} from '@/modules/roles/presentation/validators/role.validators';

export function createRoleRouter(input: {
  controller: RoleController;
  authenticate: RequestHandler;
}): Router {
  const router = Router();
  const manage = [input.authenticate, authorizePermissions(PERMISSIONS.ROLES_MANAGE)];
  router.get('/roles', ...manage, asyncHandler(input.controller.list));
  router.get('/permissions', ...manage, asyncHandler(input.controller.permissions));
  router.post(
    '/users/:id/roles',
    ...manage,
    validate({ params: userIdParamsSchema, body: assignRoleBodySchema }),
    asyncHandler(input.controller.assign),
  );
  router.delete(
    '/users/:id/roles/:roleId',
    ...manage,
    validate({ params: userRoleParamsSchema }),
    asyncHandler(input.controller.remove),
  );
  return router;
}
