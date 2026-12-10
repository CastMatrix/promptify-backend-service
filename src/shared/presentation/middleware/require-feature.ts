import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { FeatureDisabledError } from '@/shared/errors/app-error';

/**
 * Rejects every request under a router while its feature flag is off.
 * Mount it before authentication so a disabled feature never touches the session store
 * or any upstream service.
 */
export function requireFeature(enabled: boolean, feature: string): RequestHandler {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    if (!enabled) {
      next(new FeatureDisabledError(feature));
      return;
    }
    next();
  };
}
