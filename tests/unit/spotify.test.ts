import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import { SPOTIFY_OPERATIONS, SPOTIFY_SCOPES } from '@/modules/spotify/domain/catalog';
import type { SpotifyOperation } from '@/modules/spotify/domain/catalog';
import type { SpotifyConnectionRepository } from '@/modules/spotify/domain/spotify-connection';
import type { SpotifyConnection } from '@/modules/spotify/domain/spotify-connection';
import type { SpotifyCall, SpotifyGateway } from '@/modules/spotify/application/spotify-gateway';
import { CallSpotify } from '@/modules/spotify/application/use-cases/call-spotify';
import { SpotifyWebClient } from '@/modules/spotify/infrastructure/spotify-web-client';

function operation(id: string): SpotifyOperation {
  const found = SPOTIFY_OPERATIONS.find((item) => item.operationId === id);
  if (!found) {
    throw new Error(`Missing Spotify operation ${id}`);
  }
  return found;
}

describe('Spotify catalog', () => {
  it('covers the personal Web API, including search, playback, and library writes', () => {
    expect(SPOTIFY_OPERATIONS.length).toBeGreaterThanOrEqual(55);
    expect(new Set(SPOTIFY_OPERATIONS.map((item) => item.operationId)).size).toBe(
      SPOTIFY_OPERATIONS.length,
    );
    expect(operation('search').query).toEqual(
      expect.arrayContaining(['q', 'type', 'limit', 'offset']),
    );
    expect(operation('add-to-queue').path).toBe('/me/player/queue');
    expect(operation('save-library-items').method).toBe('put');
    expect(operation('upload-custom-playlist-cover').body).toBe('jpeg');
    expect(SPOTIFY_SCOPES).toEqual(expect.arrayContaining(['user-read-email', 'streaming']));
  });
});

describe('SpotifyWebClient', () => {
  it('builds the consent URL and forwards a bearer request', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const client = new SpotifyWebClient(
      {
        clientId: 'spotify-client',
        clientSecret: 'spotify-secret',
        redirectUri: 'http://localhost:3000/api/v1/spotify/callback',
      },
      async (url, init) => {
        calls.push({ url, init });
        return new Response(JSON.stringify({ albums: [] }), { status: 200 });
      },
    );

    const url = new URL(client.authorizationUrl('state-value'));
    expect(url.origin).toBe('https://accounts.spotify.com');
    expect(url.searchParams.get('client_id')).toBe('spotify-client');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/v1/spotify/callback',
    );
    expect(url.searchParams.get('scope')).toContain('user-read-email');

    const result = await client.request({
      accessToken: 'access-1',
      method: 'GET',
      path: '/search',
      query: new URLSearchParams({ q: 'miles', type: 'track' }),
      contentType: null,
      body: null,
    });

    expect(result.status).toBe(200);
    expect(result.body).toEqual({ albums: [] });
    const forwarded = new URL(calls[0]?.url ?? '');
    expect(forwarded.pathname).toBe('/v1/search');
    expect(forwarded.searchParams.get('q')).toBe('miles');
    expect((calls[0]?.init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer access-1',
    );
  });

  it('links the profile account_id when Spotify omits the older id', async () => {
    const client = new SpotifyWebClient(null, async () => {
      return new Response(JSON.stringify({ account_id: 'acct-1', display_name: 'Ada' }), {
        status: 200,
      });
    });

    await expect(client.currentProfile('access-1')).resolves.toEqual({
      id: 'acct-1',
      displayName: 'Ada',
    });
  });

  it('reports missing configuration without calling Spotify', async () => {
    const client = new SpotifyWebClient(null, async () => {
      throw new Error('Spotify should not be called');
    });
    expect(() => client.assertConfigured()).toThrow(ConflictError);
  });
});

class MemoryConnections implements SpotifyConnectionRepository {
  row: SpotifyConnection | null = null;

  async findByUserId(userId: string): Promise<SpotifyConnection | null> {
    return this.row?.userId === userId ? this.row : null;
  }

  async save(connection: SpotifyConnection): Promise<void> {
    this.row = connection;
  }

  async deleteByUserId(): Promise<boolean> {
    return false;
  }
}

describe('CallSpotify', () => {
  const search = operation('search');

  function connection(overrides: Partial<SpotifyConnection> = {}): SpotifyConnection {
    return {
      id: 'connection-1',
      userId: 'user-1',
      spotifyUserId: 'spotify-user',
      displayName: 'Ada',
      accessToken: 'old-access',
      refreshToken: 'refresh-1',
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      scope: 'user-read-email',
      ...overrides,
    };
  }

  it('refreshes an expiring token and forwards only declared query fields', async () => {
    const connections = new MemoryConnections();
    connections.row = connection({ expiresAt: new Date(Date.now() + 1000) });
    const requests: SpotifyCall[] = [];
    const gateway: SpotifyGateway = {
      assertConfigured: () => undefined,
      authorizationUrl: () => 'https://accounts.spotify.com/authorize',
      exchangeCode: async () => {
        throw new Error('unused');
      },
      refresh: async () => ({
        accessToken: 'new-access',
        refreshToken: null,
        expiresIn: 3600,
        scope: 'user-read-email',
      }),
      currentProfile: async () => ({ id: 'spotify-user', displayName: 'Ada' }),
      request: async (call) => {
        requests.push(call);
        return { status: 200, body: { tracks: { items: [] } } };
      },
    };

    const result = await new CallSpotify(gateway, connections).execute({
      userId: 'user-1',
      operation: search,
      pathParams: {},
      query: { q: 'miles', type: 'track', ignored: 'nope' },
      body: { unexpected: true },
    });

    expect(result.data).toEqual({ tracks: { items: [] } });
    expect(requests[0]?.accessToken).toBe('new-access');
    expect(requests[0]?.query.get('q')).toBe('miles');
    expect(requests[0]?.query.get('ignored')).toBeNull();
    expect(requests[0]?.body).toBeNull();
    expect(connections.row?.refreshToken).toBe('refresh-1');
  });

  it('maps a Spotify 404 and rejects a malformed path value', async () => {
    const connections = new MemoryConnections();
    connections.row = connection();
    const gateway: SpotifyGateway = {
      assertConfigured: () => undefined,
      authorizationUrl: () => '',
      exchangeCode: async () => {
        throw new Error('unused');
      },
      refresh: async () => {
        throw new Error('unused');
      },
      currentProfile: async () => ({ id: 'spotify-user', displayName: null }),
      request: async () => ({ status: 404, body: { error: { message: 'Not found' } } }),
    };
    const caller = new CallSpotify(gateway, connections);

    await expect(
      caller.execute({
        userId: 'user-1',
        operation: operation('get-an-album'),
        pathParams: { id: 'album1' },
        query: {},
        body: undefined,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);

    await expect(
      caller.execute({
        userId: 'user-1',
        operation: operation('get-an-album'),
        pathParams: { id: '../admin' },
        query: {},
        body: undefined,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
