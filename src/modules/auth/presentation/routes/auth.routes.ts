import { Router } from 'express';
import type { RequestHandler } from 'express';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';
import { validate } from '@/shared/presentation/middleware/validate';
import type { AuthController } from '@/modules/auth/presentation/controllers/auth.controller';
import {
  googleCallbackQuerySchema,
  loginBodySchema,
  refreshBodySchema,
  registerBodySchema,
} from '@/modules/auth/presentation/validators/auth.validators';

export function createAuthRouter(input: {
  controller: AuthController;
  authenticate: RequestHandler;
  registerLimiter: RequestHandler;
  loginLimiter: RequestHandler;
  refreshLimiter: RequestHandler;
}): Router {
  const router = Router();
  router.post(
    '/register',
    input.registerLimiter,
    validate({ body: registerBodySchema }),
    asyncHandler(input.controller.register),
  );
  router.post(
    '/login',
    input.loginLimiter,
    validate({ body: loginBodySchema }),
    asyncHandler(input.controller.login),
  );
  router.post(
    '/refresh',
    input.refreshLimiter,
    validate({ body: refreshBodySchema }),
    asyncHandler(input.controller.refresh),
  );
  router.post('/logout', input.authenticate, asyncHandler(input.controller.logout));
  router.post('/logout-all', input.authenticate, asyncHandler(input.controller.logoutAll));
  router.get('/me', input.authenticate, asyncHandler(input.controller.me));
  router.get('/google', asyncHandler(input.controller.googleStart));
  router.get(
    '/google/callback',
    validate({ query: googleCallbackQuerySchema }),
    asyncHandler(input.controller.googleCallback),
  );
  return router;
}
