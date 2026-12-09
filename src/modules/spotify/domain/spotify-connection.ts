/**
 * One Promptify user, one Spotify account.
 * SpotifyConnection is the stored row, including tokens. SpotifyConnectionView
 * is the public status and deliberately omits both tokens.
 */
export interface SpotifyConnection {
  id: string;
  userId: string;
  spotifyUserId: string;
  displayName: string | null;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  scope: string;
}

export interface SpotifyConnectionView {
  connected: true;
  spotifyUserId: string;
  displayName: string | null;
  scope: string;
  expiresAt: string;
}

export interface SpotifyConnectionRepository {
  findByUserId(userId: string): Promise<SpotifyConnection | null>;
  save(connection: SpotifyConnection): Promise<void>;
  deleteByUserId(userId: string): Promise<boolean>;
}
