import { Router } from 'express';
import type { AppContainer } from './container';
import { createAuthenticate } from '@/shared/presentation/middleware/authenticate';
import {
  JOIN_HOME_WINDOW_MS,
  SPOTIFY_CALL_MAX,
  SPOTIFY_WINDOW_MS,
  VINYL_UPLOAD_MAX,
  VINYL_UPLOAD_WINDOW_MS,
  createJoinHomeRateLimiter,
  createLoginRateLimiter,
  createRefreshRateLimiter,
  createRegisterRateLimiter,
  createUserRateLimiter,
} from '@/shared/presentation/middleware/rate-limit';
import { createAuthRouter } from '@/modules/auth/presentation/routes/auth.routes';
import { createCoupleRouter } from '@/modules/couples/presentation/routes/couple.routes';
import { createSpotifyRouter } from '@/modules/spotify/presentation/routes/spotify.routes';
import { createUserRouter } from '@/modules/users/presentation/routes/user.routes';
import { createRoleRouter } from '@/modules/roles/presentation/routes/role.routes';
import { requireFeature } from '@/shared/presentation/middleware/require-feature';
import { createAppConfigRouter } from '@/modules/app-config/presentation/routes/app-config.routes';
import { createPushTokenRouter } from '@/modules/notifications/presentation/push-token.routes';
import { createVinylRouter } from '@/modules/vinyl/presentation/routes/vinyl.routes';

export function registerRoutes(container: AppContainer): Router {
  const authenticate = createAuthenticate({
    verifyAccessToken: (token) => container.tokenService.verifyAccessToken(token),
    findSession: (sessionId) => container.sessionRepository.findById(sessionId),
    findUser: (userId) => container.userRepository.findById(userId),
    getAccessProfile: (userId) => container.authorizationService.getAccessProfile(userId),
  });

  const { rateLimit, features } = container.config;
  const router = Router();
  router.use('/app-config', createAppConfigRouter({ controller: container.appConfigController }));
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
  router.use(
    '/spotify',
    requireFeature(features.spotify, 'Spotify'),
    createSpotifyRouter({
      controller: container.spotifyController,
      authenticate,
      callLimiter: createUserRateLimiter(
        container.redis,
        `${rateLimit.prefix}spotify:`,
        SPOTIFY_CALL_MAX,
        SPOTIFY_WINDOW_MS,
      ),
    }),
  );
  router.use(
    '/couples',
    createCoupleRouter({
      controller: container.coupleController,
      chatController: container.chatController,
      authenticate,
      joinLimiter: createJoinHomeRateLimiter(
        container.redis,
        rateLimit.prefix,
        rateLimit.joinMax,
        JOIN_HOME_WINDOW_MS,
      ),
    }),
  );
  router.use(
    '/devices',
    createPushTokenRouter({ controller: container.pushTokenController, authenticate }),
  );
  if (container.vinylController) {
    router.use(
      '/vinyl',
      createVinylRouter({
        controller: container.vinylController,
        authenticate,
        uploadLimiter: createUserRateLimiter(
          container.redis,
          `${rateLimit.prefix}vinyl-upload:`,
          VINYL_UPLOAD_MAX,
          VINYL_UPLOAD_WINDOW_MS,
        ),
      }),
    );
  } else {
    router.use('/vinyl', requireFeature(false, 'Vinyl records'));
  }
  router.use('/', createRoleRouter({ controller: container.roleController, authenticate }));
  return router;
}
