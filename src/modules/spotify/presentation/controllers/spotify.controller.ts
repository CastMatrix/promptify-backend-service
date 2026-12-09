import type { Request, Response } from 'express';
import { AuthenticationError } from '@/shared/errors/app-error';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import { SPOTIFY_OPERATIONS } from '@/modules/spotify/domain/catalog';
import type { SpotifyOperation } from '@/modules/spotify/domain/catalog';
import type { CallSpotify } from '@/modules/spotify/application/use-cases/call-spotify';
import type {
  CompleteSpotify,
  ConnectSpotify,
  DisconnectSpotify,
  GetSpotifyConnection,
} from '@/modules/spotify/application/use-cases/spotify-account';

/**
 * HTTP edge for Spotify. Each method calls one use case and returns the
 * standard success envelope. Redirects, when configured, go only to the
 * URLs in the environment and never put tokens in the query string.
 */
function userId(req: Request): string {
  if (!req.auth) {
    throw new AuthenticationError();
  }
  return req.auth.userId;
}

function queryValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export class SpotifyController {
  constructor(
    private readonly dependencies: {
      connectSpotify: ConnectSpotify;
      completeSpotify: CompleteSpotify;
      getSpotifyConnection: GetSpotifyConnection;
      disconnectSpotify: DisconnectSpotify;
      callSpotify: CallSpotify;
      successRedirectUrl: string | null;
      failureRedirectUrl: string | null;
    },
  ) {}

  connect = async (req: Request, res: Response): Promise<void> => {
    const data = await this.dependencies.connectSpotify.execute(userId(req));
    sendSuccess(res, { message: 'Spotify authorization ready', data });
  };

  /**
   * Spotify redirects the browser here with ?code&state, or ?error when the
   * user cancels. A success or failure redirect replaces the JSON response.
   */
  callback = async (req: Request, res: Response): Promise<void> => {
    try {
      const data = await this.dependencies.completeSpotify.execute({
        code: queryValue(req.query.code),
        state: queryValue(req.query.state),
        error: queryValue(req.query.error),
      });
      if (this.dependencies.successRedirectUrl) {
        res.redirect(this.dependencies.successRedirectUrl);
        return;
      }
      sendSuccess(res, { message: 'Spotify account connected', data });
    } catch (error) {
      if (this.dependencies.failureRedirectUrl) {
        res.redirect(this.dependencies.failureRedirectUrl);
        return;
      }
      throw error;
    }
  };

  connection = async (req: Request, res: Response): Promise<void> => {
    const data = await this.dependencies.getSpotifyConnection.execute(userId(req));
    sendSuccess(res, { message: 'Spotify connection', data });
  };

  disconnect = async (req: Request, res: Response): Promise<void> => {
    await this.dependencies.disconnectSpotify.execute(userId(req));
    sendSuccess(res, { message: 'Spotify account disconnected', data: null });
  };

  operations = async (_req: Request, res: Response): Promise<void> => {
    sendSuccess(res, {
      message: 'Spotify operations',
      data: SPOTIFY_OPERATIONS.map((operation) => ({
        operationId: operation.operationId,
        summary: operation.summary,
        method: operation.method,
        path: `/spotify${operation.path}`,
        query: operation.query,
        scopes: operation.scopes,
        body: operation.body,
      })),
    });
  };

  /** One handler for every catalog operation. The operation decides path, query, and body shape. */
  call =
    (operation: SpotifyOperation) =>
    async (req: Request, res: Response): Promise<void> => {
      const result = await this.dependencies.callSpotify.execute({
        userId: userId(req),
        operation,
        pathParams: req.params,
        query: req.query,
        body: req.body,
      });
      sendSuccess(res, {
        status: result.status,
        message: operation.summary,
        data: result.data,
      });
    };
}
