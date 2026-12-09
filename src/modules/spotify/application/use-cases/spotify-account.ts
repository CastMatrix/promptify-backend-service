import { randomBytes, randomUUID } from 'node:crypto';
import { AuthenticationError, NotFoundError } from '@/shared/errors/app-error';
import type { SpotifyConnectionRepository } from '@/modules/spotify/domain/spotify-connection';
import type { SpotifyConnectionView } from '@/modules/spotify/domain/spotify-connection';
import type {
  OAuthStateStore,
  SpotifyGateway,
} from '@/modules/spotify/application/spotify-gateway';

const STATE_TTL_SECONDS = 600;

/**
 * Linking is separate from Promptify login.
 * POST /connect remembers state -> userId, because the callback arrives
 * without a bearer token. GET /callback spends that state once, exchanges
 * the code, and stores the Spotify tokens for that user.
 */
export class ConnectSpotify {
  constructor(
    private readonly gateway: SpotifyGateway,
    private readonly states: OAuthStateStore,
  ) {}

  async execute(userId: string): Promise<{ authorizationUrl: string }> {
    this.gateway.assertConfigured();
    const state = randomBytes(32).toString('base64url');
    await this.states.save(state, userId, STATE_TTL_SECONDS);
    return { authorizationUrl: this.gateway.authorizationUrl(state) };
  }
}

export class CompleteSpotify {
  constructor(
    private readonly gateway: SpotifyGateway,
    private readonly states: OAuthStateStore,
    private readonly connections: SpotifyConnectionRepository,
  ) {}

  async execute(input: {
    code?: string;
    state?: string;
    error?: string;
  }): Promise<{ spotifyUserId: string; displayName: string | null }> {
    this.gateway.assertConfigured();
    if (input.error) {
      throw new AuthenticationError('Spotify authorization was cancelled');
    }
    if (!input.code || !input.state) {
      throw new AuthenticationError('Spotify authorization is missing a code or state');
    }
    const userId = await this.states.consume(input.state);
    if (!userId) {
      throw new AuthenticationError('Spotify sign-in expired. Start again.');
    }
    const tokens = await this.gateway.exchangeCode(input.code);
    if (!tokens.refreshToken) {
      throw new AuthenticationError('Spotify did not return a refresh token. Start again.');
    }
    // /me supplies the Spotify account id. The same Promptify user reconnecting
    // keeps one row; a Spotify account already used by someone else conflicts.
    const profile = await this.gateway.currentProfile(tokens.accessToken);
    const existing = await this.connections.findByUserId(userId);
    await this.connections.save({
      id: existing?.id ?? randomUUID(),
      userId,
      spotifyUserId: profile.id,
      displayName: profile.displayName,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
      scope: tokens.scope,
    });
    return { spotifyUserId: profile.id, displayName: profile.displayName };
  }
}

/** Status for the client. Tokens stay on the server. */
export class GetSpotifyConnection {
  constructor(private readonly connections: SpotifyConnectionRepository) {}

  async execute(userId: string): Promise<SpotifyConnectionView | { connected: false }> {
    const connection = await this.connections.findByUserId(userId);
    if (!connection) {
      return { connected: false };
    }
    return {
      connected: true,
      spotifyUserId: connection.spotifyUserId,
      displayName: connection.displayName,
      scope: connection.scope,
      expiresAt: connection.expiresAt.toISOString(),
    };
  }
}

export class DisconnectSpotify {
  constructor(private readonly connections: SpotifyConnectionRepository) {}

  async execute(userId: string): Promise<void> {
    const removed = await this.connections.deleteByUserId(userId);
    if (!removed) {
      throw new NotFoundError('No Spotify account is connected');
    }
  }
}
