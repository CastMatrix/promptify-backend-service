import type { Response } from 'express';
import type { AppConfig } from '@/config/env';
import { OAUTH_STATE_COOKIE_NAME, REFRESH_COOKIE_NAME } from '@/shared/constants/headers';
import { durationToMs } from '@/shared/utils/duration';
import type { AuthResult } from '@/modules/auth/application/dto/auth-result';

function cookieBase(config: AppConfig) {
  return {
    httpOnly: true,
    secure: config.cookies.secure,
    sameSite: config.cookies.sameSite,
    ...(config.cookies.domain ? { domain: config.cookies.domain } : {}),
  };
}

export function setRefreshCookie(res: Response, config: AppConfig, refreshToken: string): void {
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...cookieBase(config),
    path: config.cookies.refreshPath,
    maxAge: durationToMs(config.jwt.refreshExpiresIn),
  });
}

export function clearRefreshCookie(res: Response, config: AppConfig): void {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    ...cookieBase(config),
    path: config.cookies.refreshPath,
  });
}

export function setOAuthStateCookie(res: Response, config: AppConfig, state: string): void {
  res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
    ...cookieBase(config),
    path: `${config.apiPrefix}/auth/google`,
    maxAge: config.cookies.oauthStateTtlMs,
  });
}

export function clearOAuthStateCookie(res: Response, config: AppConfig): void {
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    ...cookieBase(config),
    path: `${config.apiPrefix}/auth/google`,
  });
}

export function serializeAuthResult(result: AuthResult): {
  user: AuthResult['user'];
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  tokenType: 'Bearer';
} {
  return {
    user: result.user,
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
    expiresIn: result.expiresIn,
    tokenType: 'Bearer',
  };
}
