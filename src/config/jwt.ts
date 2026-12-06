import type { AppConfig } from '@/config/env';

export interface JwtSigningConfig {
  algorithm: 'RS256' | 'HS256';
  signKey: string;
  verifyKey: string;
  issuer: string;
  audience: string;
  accessExpiresIn: string;
  refreshSecret: string;
  refreshExpiresIn: string;
}

export function createJwtSigningConfig(config: AppConfig): JwtSigningConfig {
  if (
    config.jwt.algorithm === 'RS256' &&
    config.jwt.accessPrivateKey &&
    config.jwt.accessPublicKey
  ) {
    return {
      algorithm: 'RS256',
      signKey: config.jwt.accessPrivateKey,
      verifyKey: config.jwt.accessPublicKey,
      issuer: config.jwt.issuer,
      audience: config.jwt.audience,
      accessExpiresIn: config.jwt.accessExpiresIn,
      refreshSecret: config.jwt.refreshSecret,
      refreshExpiresIn: config.jwt.refreshExpiresIn,
    };
  }

  return {
    algorithm: 'HS256',
    signKey: config.jwt.accessSecret,
    verifyKey: config.jwt.accessSecret,
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    accessExpiresIn: config.jwt.accessExpiresIn,
    refreshSecret: config.jwt.refreshSecret,
    refreshExpiresIn: config.jwt.refreshExpiresIn,
  };
}
