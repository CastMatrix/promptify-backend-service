import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { AppContainer } from '@/app/container';
import { createSocketAuth } from '@/app/realtime/socket-auth';
import { userRoom } from '@/app/realtime/socket-hub';
import {
  bindSocketHandler,
  createSocketRateLimiter,
  socketData,
  type SocketHandlerOptions,
} from '@/shared/presentation/realtime/socket-handler';

const SOCKET_EVENT_LIMIT = 30;
const SOCKET_EVENT_WINDOW_MS = 10_000;

/**
 * Attaches Socket.IO to the HTTP server. Every socket joins its user room; the vinyl
 * gateway adds the home room and Listen Together events when that feature is on.
 * Returns null when no realtime feature is enabled.
 */
export function createRealtimeServer(
  httpServer: HttpServer,
  container: AppContainer,
): Server | null {
  const { config, logger } = container;
  if (
    !config.features.vinylRecords &&
    !config.features.locationSharing &&
    !config.features.batteryTogether &&
    !config.features.decisionRoulette &&
    !config.features.timeCapsules &&
    !config.features.specialMoments &&
    !config.features.watchParty &&
    !config.features.walkieTalkie &&
    !config.features.coupleTrivia &&
    !config.features.telepathy &&
    !config.features.scratchOff &&
    !config.features.splitSnap &&
    !config.features.coDraw &&
    !config.features.wishlist &&
    !config.features.memoryMap
  ) {
    return null;
  }

  const io = new Server(httpServer, {
    path: config.realtimePath,
    serveClient: false,
    cors: { origin: config.corsOrigins, credentials: true },
    pingInterval: 20_000,
    pingTimeout: 20_000,
    maxHttpBufferSize: 16 * 1024,
  });

  io.use(
    createSocketAuth({
      verifyAccessToken: (token) => container.tokenService.verifyAccessToken(token),
      findSession: (sessionId) => container.sessionRepository.findById(sessionId),
      findUser: (userId) => container.userRepository.findById(userId),
    }),
  );

  const handler: SocketHandlerOptions = {
    logger,
    exposeInternalErrors: config.exposeInternalErrors,
    allow: createSocketRateLimiter(SOCKET_EVENT_LIMIT, SOCKET_EVENT_WINDOW_MS),
  };
  const liveHandler: SocketHandlerOptions = {
    logger,
    exposeInternalErrors: config.exposeInternalErrors,
    allow: createSocketRateLimiter(120, SOCKET_EVENT_WINDOW_MS),
  };

  io.on('connection', (socket) => {
    const { userId } = socketData(socket);
    void socket.join(userRoom(userId));
    bindSocketHandler(socket, 'time:sync', handler, async () => ({ serverTime: Date.now() }));
    container.vinylGateway?.register(socket, userId, handler);
    container.locationGateway?.register(socket, userId, handler);
    container.batteryGateway?.register(socket, userId, handler);
    container.walkieGateway?.register(socket, userId, handler);
    container.coDrawGateway?.register(socket, userId, handler, liveHandler);
    container.hapticGateway.register(socket, userId, handler);
    container.chatGateway.register(socket, userId, handler);
  });

  container.realtime.attach(io);
  logger.info({ path: config.realtimePath }, 'realtime server attached');
  return io;
}
