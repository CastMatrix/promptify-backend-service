import { Router } from 'express';
import type { AppContainer } from './container';
import { createAuthenticate } from '@/shared/presentation/middleware/authenticate';
import {
  createLoginRateLimiter,
  createRefreshRateLimiter,
  createRegisterRateLimiter,
} from '@/shared/presentation/middleware/rate-limit';
import { createAuthRouter } from '@/modules/auth/presentation/routes/auth.routes';
import { createUserRouter } from '@/modules/users/presentation/routes/user.routes';
import { createRoleRouter } from '@/modules/roles/presentation/routes/role.routes';

export function registerRoutes(container: AppContainer): Router {
  const authenticate = createAuthenticate({
    verifyAccessToken: (token) => container.tokenService.verifyAccessToken(token),
    findSession: (sessionId) => container.sessionRepository.findById(sessionId),
    findUser: (userId) => container.userRepository.findById(userId),
    getAccessProfile: (userId) => container.authorizationService.getAccessProfile(userId),
  });

  const { rateLimit } = container.config;
  const router = Router();
  router.use(
    '/auth',
    createAuthRouter({
      controller: container.authController,
      authenticate,
      registerLimiter: createRegisterRateLimiter(
        container.redis,
        rateLimit.prefix,
        rateLimit.registerMax,
        rateLimit.windowMs,
      ),
      loginLimiter: createLoginRateLimiter(
        container.redis,
        rateLimit.prefix,
        rateLimit.loginMax,
        rateLimit.windowMs,
      ),
      refreshLimiter: createRefreshRateLimiter(
        container.redis,
        rateLimit.prefix,
        rateLimit.refreshMax,
        rateLimit.windowMs,
      ),
    }),
  );
  router.use('/users', createUserRouter({ controller: container.userController, authenticate }));
  router.use('/', createRoleRouter({ controller: container.roleController, authenticate }));
  return router;
}
