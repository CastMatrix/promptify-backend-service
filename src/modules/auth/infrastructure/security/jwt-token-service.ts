import jwt, { type SignOptions } from 'jsonwebtoken';
import { AuthenticationError } from '@/shared/errors/app-error';
import { hmacSha256, randomToken } from '@/shared/utils/crypto';
import type { JwtSigningConfig } from '@/config/jwt';
import type {
  AccessTokenClaims,
  TokenService,
} from '@/modules/auth/application/interfaces/token-service';

interface AccessPayload extends jwt.JwtPayload {
  sid?: unknown;
}

export class JwtTokenService implements TokenService {
  constructor(private readonly config: JwtSigningConfig) {}

  signAccessToken(claims: AccessTokenClaims): string {
    const options: SignOptions = {
      algorithm: this.config.algorithm,
      expiresIn: this.config.accessExpiresIn as SignOptions['expiresIn'],
      issuer: this.config.issuer,
      audience: this.config.audience,
      subject: claims.sub,
    };
    return jwt.sign({ sid: claims.sid }, this.config.signKey, options);
  }

  verifyAccessToken(token: string): AccessTokenClaims {
    try {
      const payload = jwt.verify(token, this.config.verifyKey, {
        algorithms: [this.config.algorithm],
        issuer: this.config.issuer,
        audience: this.config.audience,
        clockTolerance: 5,
      });
      if (
        typeof payload === 'string' ||
        typeof payload.sub !== 'string' ||
        typeof payload.sid !== 'string'
      ) {
        throw new AuthenticationError('Invalid access token');
      }
      const typed = payload as AccessPayload;
      if (!typed.sub || typeof typed.sid !== 'string') {
        throw new AuthenticationError('Invalid access token');
      }
      return { sub: typed.sub, sid: typed.sid };
    } catch (error) {
      if (error instanceof AuthenticationError) {
        throw error;
      }
      throw new AuthenticationError('Invalid access token', null, { cause: error });
    }
  }

  generateRefreshToken(): string {
    return randomToken(32);
  }

  hashRefreshToken(token: string): string {
    return hmacSha256(this.config.refreshSecret, token);
  }
}
