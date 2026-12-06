import type { NextFunction, Request, Response } from 'express';
import { AuthenticationError } from '@/shared/errors/app-error';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';

export interface AccessClaims {
  sub: string;
  sid: string;
}

export interface ActiveSession {
  id: string;
  isActive(now: Date): boolean;
}

export interface AuthenticatableUser {
  id: string;
  ensureCanAuthenticate(): void;
}

export interface AuthenticateDeps {
  verifyAccessToken(token: string): AccessClaims;
  findSession(sessionId: string): Promise<ActiveSession | null>;
  findUser(userId: string): Promise<AuthenticatableUser | null>;
  getAccessProfile(userId: string): Promise<{ roles: string[]; permissions: string[] }>;
}

export function createAuthenticate(deps: AuthenticateDeps) {
  return asyncHandler(async function authenticate(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) {
      throw new AuthenticationError('Authentication required');
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      throw new AuthenticationError('Authentication required');
    }

    const claims = deps.verifyAccessToken(token);
    const session = await deps.findSession(claims.sid);
    const now = new Date();
    if (!session || !session.isActive(now) || session.id !== claims.sid) {
      throw new AuthenticationError('Session is no longer valid');
    }

    const user = await deps.findUser(claims.sub);
    if (!user || user.id !== claims.sub) {
      throw new AuthenticationError('Authentication required');
    }
    user.ensureCanAuthenticate();

    const profile = await deps.getAccessProfile(user.id);
    req.auth = {
      userId: user.id,
      sessionId: session.id,
      roles: profile.roles,
      permissions: new Set(profile.permissions),
    };
    next();
  });
}
