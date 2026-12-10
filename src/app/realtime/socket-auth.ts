import type { Socket } from 'socket.io';
import type { AuthenticateDeps } from '@/shared/presentation/middleware/authenticate';
import { socketData } from '@/shared/presentation/realtime/socket-handler';

export const SOCKET_UNAUTHORIZED = 'unauthorized';

type SocketAuthDeps = Pick<AuthenticateDeps, 'verifyAccessToken' | 'findSession' | 'findUser'>;

function tokenFrom(socket: Socket): string | null {
  const auth = socket.handshake.auth as { token?: unknown } | undefined;
  if (typeof auth?.token === 'string' && auth.token.trim()) {
    return auth.token.trim();
  }
  return null;
}

/**
 * Runs the same checks as the REST authenticate middleware on the handshake token.
 * Clients that receive "unauthorized" should refresh their access token and reconnect.
 */
export function createSocketAuth(deps: SocketAuthDeps) {
  return (socket: Socket, next: (error?: Error) => void): void => {
    void (async () => {
      const token = tokenFrom(socket);
      if (!token) {
        throw new Error(SOCKET_UNAUTHORIZED);
      }
      const claims = deps.verifyAccessToken(token);
      const session = await deps.findSession(claims.sid);
      if (!session || !session.isActive(new Date()) || session.id !== claims.sid) {
        throw new Error(SOCKET_UNAUTHORIZED);
      }
      const user = await deps.findUser(claims.sub);
      if (!user || user.id !== claims.sub) {
        throw new Error(SOCKET_UNAUTHORIZED);
      }
      user.ensureCanAuthenticate();
      const data = socketData(socket);
      data.userId = user.id;
      data.sessionId = session.id;
    })().then(
      () => next(),
      () => next(new Error(SOCKET_UNAUTHORIZED)),
    );
  };
}
