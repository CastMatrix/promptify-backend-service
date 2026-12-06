export interface GoogleIdentity {
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

export interface GoogleOAuthClient {
  buildAuthorizationUrl(state: string): string;
  exchangeCode(code: string): Promise<GoogleIdentity>;
}
