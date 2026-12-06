import { OAuth2Client } from 'google-auth-library';
import { AuthenticationError } from '@/shared/errors/app-error';
import type { AppConfig } from '@/config/env';
import type {
  GoogleIdentity,
  GoogleOAuthClient,
} from '@/modules/auth/application/interfaces/google-oauth-client';

const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

export class GoogleOAuthClientImpl implements GoogleOAuthClient {
  private readonly client: OAuth2Client;

  constructor(private readonly config: AppConfig['google']) {
    this.client = new OAuth2Client(config.clientId, config.clientSecret, config.callbackUrl);
  }

  buildAuthorizationUrl(state: string): string {
    return this.client.generateAuthUrl({
      access_type: 'online',
      scope: ['openid', 'email', 'profile'],
      state,
      prompt: 'select_account',
    });
  }

  async exchangeCode(code: string): Promise<GoogleIdentity> {
    try {
      const { tokens } = await this.client.getToken(code);
      if (!tokens.id_token) {
        throw new AuthenticationError('Google did not return an identity token');
      }
      const ticket = await this.client.verifyIdToken({
        idToken: tokens.id_token,
        audience: this.config.clientId,
      });
      const payload = ticket.getPayload();
      if (!payload?.sub || !payload.email || !payload.iss || !GOOGLE_ISSUERS.has(payload.iss)) {
        throw new AuthenticationError('Google identity token is invalid');
      }
      if (payload.aud !== this.config.clientId) {
        throw new AuthenticationError('Google identity token audience is invalid');
      }
      const fallbackName = payload.email.split('@')[0] ?? 'User';
      return {
        providerUserId: payload.sub,
        email: payload.email,
        emailVerified: payload.email_verified === true,
        name: payload.name?.trim() || fallbackName,
      };
    } catch (error) {
      if (error instanceof AuthenticationError) {
        throw error;
      }
      throw new AuthenticationError('Google authentication failed', null, { cause: error });
    }
  }
}
