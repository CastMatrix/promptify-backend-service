import { Router } from 'express';
import type { RequestHandler } from 'express';
import { SPOTIFY_OPERATIONS } from '@/modules/spotify/domain/catalog';
import type { SpotifyController } from '@/modules/spotify/presentation/controllers/spotify.controller';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';

/**
 * Mounted at /api/v1/spotify.
 *
 * Account routes are written by hand. Catalog routes are one Express route per
 * Spotify operation, so GET /api/v1/spotify/search is Spotify's GET /search.
 * The callback is public: Spotify's browser redirect does not carry a Promptify
 * access token. The state stored at /connect is what ties that redirect to a user.
 * Catalog calls are rate-limited per user; linking is not, because it is rare.
 */
function expressPath(spotifyPath: string): string {
  // Spotify writes "{playlist_id}". Express writes ":playlist_id".
  return spotifyPath.replace(/\{([A-Za-z0-9_]+)\}/g, ':$1');
}

export function createSpotifyRouter(input: {
  controller: SpotifyController;
  authenticate: RequestHandler;
  callLimiter: RequestHandler;
}): Router {
  const router = Router();
  router.post('/connect', input.authenticate, asyncHandler(input.controller.connect));
  router.get('/callback', asyncHandler(input.controller.callback));
  router.get('/connection', input.authenticate, asyncHandler(input.controller.connection));
  router.delete('/connection', input.authenticate, asyncHandler(input.controller.disconnect));
  router.get('/operations', input.authenticate, asyncHandler(input.controller.operations));

  // Registered after the account routes so /connection never matches a catalog path.
  for (const operation of SPOTIFY_OPERATIONS) {
    router[operation.method](
      expressPath(operation.path),
      input.authenticate,
      input.callLimiter,
      asyncHandler(input.controller.call(operation)),
    );
  }
  return router;
}
