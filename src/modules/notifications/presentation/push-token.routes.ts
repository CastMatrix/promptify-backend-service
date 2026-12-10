import { Router } from 'express';
import type { RequestHandler } from 'express';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';
import { validate } from '@/shared/presentation/middleware/validate';
import {
  registerPushTokenBodySchema,
  unregisterPushTokenBodySchema,
  type PushTokenController,
} from '@/modules/notifications/presentation/push-token.controller';

export function createPushTokenRouter(input: {
  controller: PushTokenController;
  authenticate: RequestHandler;
}): Router {
  const router = Router();
  router.use(input.authenticate);
  router.put(
    '/push-token',
    validate({ body: registerPushTokenBodySchema }),
    asyncHandler(input.controller.register),
  );
  router.delete(
    '/push-token',
    validate({ body: unregisterPushTokenBodySchema }),
    asyncHandler(input.controller.unregister),
  );
  return router;
}
