import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  InternalServerError,
  NotFoundError,
  RateLimitError,
  ValidationError,
} from '@/shared/errors/app-error';
import type { SpotifyOperation } from '@/modules/spotify/domain/catalog';
import type {
  SpotifyConnection,
  SpotifyConnectionRepository,
} from '@/modules/spotify/domain/spotify-connection';
import type { SpotifyGateway } from '@/modules/spotify/application/spotify-gateway';
import { spotifyErrorMessage } from '@/modules/spotify/application/spotify-message';

const REFRESH_SKEW_MS = 60_000;
// Spotify ids are base62. The "{type}" segment is "artists" or "tracks". Dots and slashes are rejected.
const PATH_VALUE = /^[A-Za-z0-9]{1,64}$/;
const MAX_QUERY_LENGTH = 2000;
const MAX_IMAGE_BYTES = 256 * 1024;

/**
 * Forwards one catalog operation to Spotify for the signed-in user's linked account.
 * This is not an open proxy: the path template, query names, and body kind come
 * from the generated catalog. The caller's Authorization header is never sent upstream.
 */
export class CallSpotify {
  constructor(
    private readonly gateway: SpotifyGateway,
    private readonly connections: SpotifyConnectionRepository,
  ) {}

  async execute(input: {
    userId: string;
    operation: SpotifyOperation;
    pathParams: Record<string, string | undefined>;
    query: Record<string, unknown>;
    body: unknown;
  }): Promise<{ status: number; data: unknown }> {
    this.gateway.assertConfigured();
    const stored = await this.connections.findByUserId(input.userId);
    if (!stored) {
      throw new ConflictError('Connect a Spotify account first');
    }

    const path = fillPath(input.operation.path, input.pathParams);
    const query = buildQuery(input.operation.query, input.query);
    const payload = buildBody(input.operation, input.body);
    let connection = await this.ensureFresh(stored);
    let result = await this.gateway.request({
      accessToken: connection.accessToken,
      method: input.operation.method.toUpperCase(),
      path,
      query,
      contentType: payload.contentType,
      body: payload.body,
    });
    // A 401 can mean the access token was revoked early. Refresh once and retry.
    if (result.status === 401) {
      connection = await this.forceRefresh(connection);
      result = await this.gateway.request({
        accessToken: connection.accessToken,
        method: input.operation.method.toUpperCase(),
        path,
        query,
        contentType: payload.contentType,
        body: payload.body,
      });
    }
    return mapResult(result.status, result.body);
  }

  /** Refresh a minute early so a request does not fail on the expiry boundary. */
  private async ensureFresh(connection: SpotifyConnection): Promise<SpotifyConnection> {
    if (connection.expiresAt.getTime() - Date.now() > REFRESH_SKEW_MS) {
      return connection;
    }
    return this.forceRefresh(connection);
  }

  private async forceRefresh(connection: SpotifyConnection): Promise<SpotifyConnection> {
    const tokens = await this.gateway.refresh(connection.refreshToken);
    const next: SpotifyConnection = {
      ...connection,
      accessToken: tokens.accessToken,
      // Spotify often omits a new refresh token. Keep the one we already stored.
      refreshToken: tokens.refreshToken ?? connection.refreshToken,
      expiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
      scope: tokens.scope || connection.scope,
    };
    await this.connections.save(next);
    return next;
  }
}

function fillPath(template: string, params: Record<string, string | undefined>): string {
  return template.replace(/\{([A-Za-z0-9_]+)\}/g, (_match, name: string) => {
    const value = params[name];
    if (!value || !PATH_VALUE.test(value)) {
      throw new ValidationError('Request validation failed', [
        { path: `params.${name}`, message: 'Invalid Spotify path value' },
      ]);
    }
    return encodeURIComponent(value);
  });
}

/** Drops query names the operation does not declare, so clients cannot add extra upstream parameters. */
function buildQuery(allowed: readonly string[], query: Record<string, unknown>): URLSearchParams {
  const params = new URLSearchParams();
  for (const name of allowed) {
    const value = query[name];
    if (value === undefined) {
      continue;
    }
    const text = queryText(name, value);
    if (text) {
      params.set(name, text);
    }
  }
  return params;
}

function queryText(name: string, value: unknown): string {
  const parts = Array.isArray(value) ? value : [value];
  const texts = parts.map((part) => {
    if (typeof part !== 'string' || part.length > MAX_QUERY_LENGTH) {
      throw new ValidationError('Request validation failed', [
        { path: `query.${name}`, message: 'Expected a string of at most 2000 characters' },
      ]);
    }
    return part;
  });
  return texts.filter(Boolean).join(',');
}

/**
 * Playlist covers are the only non-JSON Spotify body. Our API still accepts
 * JSON { imageBase64 } because every write on this server requires application/json.
 * Spotify itself receives the raw base64 with Content-Type image/jpeg.
 */
function buildBody(
  operation: SpotifyOperation,
  body: unknown,
): { contentType: 'application/json' | 'image/jpeg' | null; body: string | null } {
  if (operation.body === 'none') {
    return { contentType: null, body: null };
  }
  if (operation.body === 'jpeg') {
    return { contentType: 'image/jpeg', body: imagePayload(body) };
  }
  if (body === undefined || body === null) {
    return { contentType: 'application/json', body: '{}' };
  }
  if (typeof body !== 'object') {
    throw new ValidationError('Request validation failed', [
      { path: 'body', message: 'Expected a JSON object' },
    ]);
  }
  return { contentType: 'application/json', body: JSON.stringify(body) };
}

function imagePayload(body: unknown): string {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Request validation failed', [
      { path: 'body.imageBase64', message: 'Expected { imageBase64 }' },
    ]);
  }
  const value = (body as { imageBase64?: unknown }).imageBase64;
  if (typeof value !== 'string' || value.length === 0 || value.length > 360_000) {
    throw new ValidationError('Request validation failed', [
      { path: 'body.imageBase64', message: 'Expected a base64 JPEG up to 256KB' },
    ]);
  }
  const matched = value.match(/^data:image\/jpeg;base64,([\s\S]+)$/i);
  const payload = (matched?.[1] ?? value).replace(/\s/g, '');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(payload)) {
    throw new ValidationError('Request validation failed', [
      { path: 'body.imageBase64', message: 'Expected a base64 JPEG' },
    ]);
  }
  const bytes = Buffer.from(payload, 'base64').length;
  if (bytes === 0 || bytes > MAX_IMAGE_BYTES) {
    throw new ValidationError('Request validation failed', [
      { path: 'body.imageBase64', message: 'JPEG must be between 1 byte and 256KB' },
    ]);
  }
  return payload;
}

/**
 * Success stays inside the API envelope. Spotify 202/204 (cover upload, empty
 * player state) become 200 with data null. Other statuses become AppError codes
 * this API already uses. There is no separate bad-gateway code.
 */
function mapResult(status: number, body: unknown): { status: number; data: unknown } {
  if (status === 200 || status === 201) {
    return { status, data: body };
  }
  if (status === 202 || status === 204) {
    return { status: 200, data: null };
  }
  const message = spotifyErrorMessage(body) ?? `Spotify returned ${status}`;
  if (status === 400) {
    throw new ValidationError(message);
  }
  if (status === 401) {
    throw new AuthenticationError('Spotify rejected the account token. Reconnect Spotify.');
  }
  if (status === 403) {
    throw new AuthorizationError(message);
  }
  if (status === 404) {
    throw new NotFoundError(message);
  }
  if (status === 409) {
    throw new ConflictError(message);
  }
  if (status === 429) {
    throw new RateLimitError(message);
  }
  throw new InternalServerError('Spotify request failed');
}
