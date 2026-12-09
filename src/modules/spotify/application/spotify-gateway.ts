/**
 * What the use cases need from Spotify. The HTTP client implements this.
 * Tests pass a fake so they never call accounts.spotify.com or api.spotify.com.
 */
export interface SpotifyTokenSet {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
  scope: string;
}

export interface SpotifyProfile {
  id: string;
  displayName: string | null;
}

export interface SpotifyCall {
  accessToken: string;
  method: string;
  path: string;
  query: URLSearchParams;
  contentType: 'application/json' | 'image/jpeg' | null;
  body: string | null;
}

export interface SpotifyGateway {
  assertConfigured(): void;
  authorizationUrl(state: string): string;
  exchangeCode(code: string): Promise<SpotifyTokenSet>;
  refresh(refreshToken: string): Promise<SpotifyTokenSet>;
  currentProfile(accessToken: string): Promise<SpotifyProfile>;
  request(call: SpotifyCall): Promise<{ status: number; body: unknown; raw?: string }>;
}

/** Binds a Spotify redirect back to the Promptify user who started it. */
export interface OAuthStateStore {
  save(state: string, userId: string, ttlSeconds: number): Promise<void>;
  consume(state: string): Promise<string | null>;
}
