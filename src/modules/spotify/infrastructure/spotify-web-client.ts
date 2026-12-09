import { AuthenticationError, ConflictError, InternalServerError } from '@/shared/errors/app-error';
import { SPOTIFY_SCOPES } from '@/modules/spotify/domain/catalog';
import type {
  SpotifyCall,
  SpotifyGateway,
  SpotifyProfile,
  SpotifyTokenSet,
} from '@/modules/spotify/application/spotify-gateway';
import { spotifyErrorMessage } from '@/modules/spotify/application/spotify-message';

// OAuth uses the accounts host. Catalog calls use the API host with the user's bearer token.
const ACCOUNTS_URL = 'https://accounts.spotify.com';
const API_URL = 'https://api.spotify.com/v1';
const REQUEST_TIMEOUT_MS = 15_000;

export interface SpotifyCredentials {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Talks to Spotify. credentials is null when the three Spotify env vars are unset,
 * and the rest of the app still starts. assertConfigured turns those calls into
 * "Spotify is not configured" instead of sending a request.
 * fetchImpl is injectable so tests can record the URL and headers.
 */
export class SpotifyWebClient implements SpotifyGateway {
  constructor(
    private readonly credentials: SpotifyCredentials | null,
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  assertConfigured(): void {
    if (!this.credentials) {
      throw new ConflictError('Spotify is not configured');
    }
  }

  /** Consent URL. The scope list is every scope declared by the personal-tier spec. */
  authorizationUrl(state: string): string {
    const credentials = this.requiredCredentials();
    const url = new URL(`${ACCOUNTS_URL}/authorize`);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('client_id', credentials.clientId);
    url.searchParams.set('redirect_uri', credentials.redirectUri);
    url.searchParams.set('state', state);
    url.searchParams.set('scope', SPOTIFY_SCOPES.join(' '));
    return url.toString();
  }

  exchangeCode(code: string): Promise<SpotifyTokenSet> {
    const credentials = this.requiredCredentials();
    return this.tokenRequest(credentials, {
      grant_type: 'authorization_code',
      code,
      redirect_uri: credentials.redirectUri,
    });
  }

  refresh(refreshToken: string): Promise<SpotifyTokenSet> {
    return this.tokenRequest(this.requiredCredentials(), {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });
  }

  async currentProfile(accessToken: string): Promise<SpotifyProfile> {
    const result = await this.request({
      accessToken,
      method: 'GET',
      path: '/me',
      query: new URLSearchParams(),
      contentType: null,
      body: null,
    });
    if (result.status !== 200 || !isRecord(result.body)) {
      throw profileReadError(result.status, result.body, result.raw);
    }
    // Spotify's current profile uses account_id for linking. id is the older field.
    const accountId = result.body.account_id;
    const legacyId = result.body.id;
    const id =
      typeof accountId === 'string' ? accountId : typeof legacyId === 'string' ? legacyId : null;
    if (!id) {
      throw profileReadError(result.status, result.body, result.raw);
    }
    const displayName = result.body.display_name;
    return {
      id,
      displayName: typeof displayName === 'string' ? displayName : null,
    };
  }

  async request(call: SpotifyCall): Promise<{ status: number; body: unknown; raw: string }> {
    const url = new URL(`${API_URL}${call.path}`);
    url.search = call.query.toString();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${call.accessToken}`,
      Accept: 'application/json',
    };
    if (call.contentType) {
      headers['Content-Type'] = call.contentType;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), {
        method: call.method,
        headers,
        body: call.body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new InternalServerError('Spotify is unreachable', { cause: error });
    }

    if (response.status === 202 || response.status === 204) {
      return { status: response.status, body: null, raw: '' };
    }
    const text = await response.text();
    if (!text) {
      return { status: response.status, body: null, raw: '' };
    }
    try {
      return { status: response.status, body: JSON.parse(text) as unknown, raw: text };
    } catch {
      return { status: response.status, body: null, raw: text };
    }
  }

  private requiredCredentials(): SpotifyCredentials {
    this.assertConfigured();
    return this.credentials as SpotifyCredentials;
  }

  /**
   * Token requests authenticate the app with HTTP Basic (client id and secret),
   * not the user's bearer token. The body is form-encoded, which Spotify requires.
   */
  private async tokenRequest(
    credentials: SpotifyCredentials,
    fields: Record<string, string>,
  ): Promise<SpotifyTokenSet> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${ACCOUNTS_URL}/api/token`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${credentials.clientId}:${credentials.clientSecret}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: new URLSearchParams(fields).toString(),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new InternalServerError('Spotify is unreachable', { cause: error });
    }

    const text = await response.text();
    const payload: unknown = text ? JSON.parse(text) : null;
    if (!response.ok) {
      throw new AuthenticationError(spotifyErrorMessage(payload) ?? 'Spotify authorization failed');
    }
    if (!isRecord(payload) || typeof payload.access_token !== 'string') {
      throw new AuthenticationError('Spotify authorization response was incomplete');
    }
    const expiresIn = payload.expires_in;
    if (typeof expiresIn !== 'number' || !Number.isFinite(expiresIn)) {
      throw new AuthenticationError('Spotify authorization response was incomplete');
    }
    return {
      accessToken: payload.access_token,
      refreshToken: typeof payload.refresh_token === 'string' ? payload.refresh_token : null,
      expiresIn,
      scope: typeof payload.scope === 'string' ? payload.scope : '',
    };
  }
}

function profileReadError(
  status: number,
  body: unknown,
  raw: string | undefined,
): AuthenticationError {
  const parsed = spotifyErrorMessage(body);
  const preview = safePreview(raw ?? '');
  const detail = parsed ?? (preview.length > 0 ? preview : 'empty or non-JSON body');
  return new AuthenticationError(`Spotify profile could not be read (HTTP ${status}): ${detail}`);
}

function safePreview(raw: string): string {
  return raw
    .replace(/Bearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/access_token"\s*:\s*"[^"]*"/gi, 'access_token":"[redacted]"')
    .replace(/\s+/g, ' ')
    .slice(0, 180);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}
