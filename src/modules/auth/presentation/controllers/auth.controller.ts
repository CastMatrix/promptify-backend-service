import type { Request, Response } from 'express';
import type { AppConfig } from '@/config/env';
import { OAUTH_STATE_COOKIE_NAME } from '@/shared/constants/headers';
import { AuthenticationError } from '@/shared/errors/app-error';
import { randomToken, timingSafeEqualString } from '@/shared/utils/crypto';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import { readClientMetadata, readCookie } from '@/shared/presentation/http/client-metadata';
import type { RegisterUser } from '@/modules/auth/application/use-cases/register-user';
import type { LoginUser } from '@/modules/auth/application/use-cases/login-user';
import type { RefreshSession } from '@/modules/auth/application/use-cases/refresh-session';
import type { Logout, LogoutAll } from '@/modules/auth/application/use-cases/logout';
import type { GetCurrentUser } from '@/modules/auth/application/use-cases/get-current-user';
import type {
  BeginGoogleOAuth,
  CompleteGoogleOAuth,
} from '@/modules/auth/application/use-cases/google-oauth';
import type {
  GoogleCallbackQuery,
  LoginBody,
  RefreshBody,
  RegisterBody,
} from '@/modules/auth/presentation/validators/auth.validators';
import {
  clearOAuthStateCookie,
  clearRefreshCookie,
  serializeAuthResult,
  setOAuthStateCookie,
  setRefreshCookie,
} from '@/modules/auth/presentation/serializers/auth.serializer';

export class AuthController {
  constructor(
    private readonly dependencies: {
      config: AppConfig;
      registerUser: RegisterUser;
      loginUser: LoginUser;
      refreshSession: RefreshSession;
      logout: Logout;
      logoutAll: LogoutAll;
      getCurrentUser: GetCurrentUser;
      beginGoogleOAuth: BeginGoogleOAuth;
      completeGoogleOAuth: CompleteGoogleOAuth;
    },
  ) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const body = req.validated?.body as RegisterBody;
    const result = await this.dependencies.registerUser.execute(body, readClientMetadata(req));
    setRefreshCookie(res, this.dependencies.config, result.refreshToken);
    sendSuccess(res, {
      status: 201,
      message: 'Registered successfully',
      data: serializeAuthResult(result),
    });
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const body = req.validated?.body as LoginBody;
    const result = await this.dependencies.loginUser.execute(body, readClientMetadata(req));
    setRefreshCookie(res, this.dependencies.config, result.refreshToken);
    sendSuccess(res, {
      message: 'Logged in successfully',
      data: serializeAuthResult(result),
    });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const body = (req.validated?.body ?? {}) as RefreshBody;
    const refreshToken = body.refreshToken ?? readCookie(req, 'refresh_token');
    if (!refreshToken) {
      throw new AuthenticationError('Refresh token is required');
    }
    const result = await this.dependencies.refreshSession.execute(refreshToken);
    setRefreshCookie(res, this.dependencies.config, result.refreshToken);
    sendSuccess(res, {
      message: 'Session refreshed successfully',
      data: serializeAuthResult(result),
    });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    if (!req.auth) {
      throw new AuthenticationError('Authentication required');
    }
    await this.dependencies.logout.execute(req.auth.sessionId);
    clearRefreshCookie(res, this.dependencies.config);
    sendSuccess(res, { message: 'Logged out successfully', data: null });
  };

  logoutAll = async (req: Request, res: Response): Promise<void> => {
    if (!req.auth) {
      throw new AuthenticationError('Authentication required');
    }
    await this.dependencies.logoutAll.execute(req.auth.userId);
    clearRefreshCookie(res, this.dependencies.config);
    sendSuccess(res, { message: 'Logged out from all sessions', data: null });
  };

  me = async (req: Request, res: Response): Promise<void> => {
    if (!req.auth) {
      throw new AuthenticationError('Authentication required');
    }
    const user = await this.dependencies.getCurrentUser.execute(req.auth.userId);
    sendSuccess(res, { message: 'Current user fetched successfully', data: user });
  };

  googleStart = async (_req: Request, res: Response): Promise<void> => {
    const state = randomToken(32);
    setOAuthStateCookie(res, this.dependencies.config, state);
    const url = this.dependencies.beginGoogleOAuth.execute(state);
    res.redirect(url);
  };

  googleCallback = async (req: Request, res: Response): Promise<void> => {
    const query = req.validated?.query as GoogleCallbackQuery;
    const expected = readCookie(req, OAUTH_STATE_COOKIE_NAME);
    clearOAuthStateCookie(res, this.dependencies.config);

    const failure = (message: string): void => {
      const redirectUrl = this.dependencies.config.google.failureRedirectUrl;
      if (redirectUrl) {
        const target = new URL(redirectUrl);
        target.searchParams.set('error', 'oauth_failed');
        res.redirect(target.toString());
        return;
      }
      throw new AuthenticationError(message);
    };

    if (
      query.error ||
      !query.code ||
      !query.state ||
      !expected ||
      !timingSafeEqualString(expected, query.state)
    ) {
      failure('Invalid OAuth state');
      return;
    }

    try {
      const result = await this.dependencies.completeGoogleOAuth.execute(
        query.code,
        readClientMetadata(req),
      );
      setRefreshCookie(res, this.dependencies.config, result.refreshToken);
      const successUrl = this.dependencies.config.google.successRedirectUrl;
      if (successUrl) {
        res.redirect(successUrl);
        return;
      }
      sendSuccess(res, {
        message: 'Google authentication succeeded',
        data: serializeAuthResult(result),
      });
    } catch (error) {
      if (this.dependencies.config.google.failureRedirectUrl) {
        const target = new URL(this.dependencies.config.google.failureRedirectUrl);
        target.searchParams.set('error', 'oauth_failed');
        res.redirect(target.toString());
        return;
      }
      throw error;
    }
  };
}
