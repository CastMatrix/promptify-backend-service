import { Router } from 'express';
import type { AppConfigController } from '@/modules/app-config/presentation/controllers/app-config.controller';

/** Public. The app reads flags before sign-in so it never calls a disabled feature. */
export function createAppConfigRouter(input: { controller: AppConfigController }): Router {
  const router = Router();
  router.get('/', input.controller.show);
  return router;
}
