export interface AccessTokenClaims {
  sub: string;
  sid: string;
}

export interface TokenService {
  signAccessToken(claims: AccessTokenClaims): string;
  verifyAccessToken(token: string): AccessTokenClaims;
  generateRefreshToken(): string;
  hashRefreshToken(token: string): string;
}
