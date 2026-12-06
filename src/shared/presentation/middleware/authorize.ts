import type { NextFunction, Request, Response } from 'express';
import { AuthenticationError, AuthorizationError } from '@/shared/errors/app-error';

function requireAuth(req: Request): NonNullable<Request['auth']> {
  if (!req.auth) {
    throw new AuthenticationError('Authentication required');
  }
  return req.auth;
}

export function authorizePermissions(...required: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const auth = requireAuth(req);
      const allowed = required.every((permission) => auth.permissions.has(permission));
      if (!allowed) {
        throw new AuthorizationError();
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function authorizeRoles(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const auth = requireAuth(req);
      const allowed = roles.some((role) => auth.roles.includes(role));
      if (!allowed) {
        throw new AuthorizationError();
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}
