import type { Socket } from 'socket.io';
import {
  bindSocketHandler,
  socketData,
  type SocketHandlerOptions,
} from '@/shared/presentation/realtime/socket-handler';
import { PLAYBACK_ACTIONS } from '@/modules/vinyl/domain/playback';
import type { HomeDirectory } from '@/modules/vinyl/application/ports';
import type {
  ApplyPlaybackCommand,
  GetPlaybackState,
  PlaybackSnapshot,
} from '@/modules/vinyl/application/use-cases/playback';
import type { PlaybackStateView } from '@/modules/vinyl/application/views';
import {
  listeningPayloadSchema,
  parsePlaybackCommand,
} from '@/modules/vinyl/presentation/validators/vinyl.validators';

export const VINYL_SOCKET_EVENTS = {
  sync: 'vinyl:sync',
  listening: 'vinyl:listening',
  presence: 'vinyl:presence',
} as const;

interface Listener {
  userId: string;
  homeId: string;
  recordId: string;
}

export interface VinylSyncResult extends PlaybackSnapshot {
  partnerListening: boolean;
  partnerRecordId: string | null;
}

/**
 * Listen Together over Socket.IO. Each turntable action is applied through the same use case
 * as REST, stored for resync, and broadcast to the home. "Listening" presence is kept in
 * memory per socket and cleared on disconnect.
 */
export class VinylGateway {
  private readonly listeners = new Map<string, Listener>();

  constructor(
    private readonly dependencies: {
      applyPlayback: ApplyPlaybackCommand;
      getPlaybackState: GetPlaybackState;
      directory: HomeDirectory;
      homeRoom: (homeId: string) => string;
    },
  ) {}

  register(socket: Socket, userId: string, handler: SocketHandlerOptions): void {
    void this.joinHome(socket, userId).catch((error: unknown) => {
      handler.logger.warn({ err: error, userId }, 'socket could not join home room');
    });

    for (const action of PLAYBACK_ACTIONS) {
      bindSocketHandler<PlaybackStateView>(socket, `vinyl:${action}`, handler, async (payload) => {
        const command = parsePlaybackCommand(action, payload);
        return this.dependencies.applyPlayback.execute({
          userId,
          command,
          originSocketId: socket.id,
        });
      });
    }

    bindSocketHandler<VinylSyncResult>(socket, VINYL_SOCKET_EVENTS.sync, handler, async () => {
      const homeId = await this.joinHome(socket, userId);
      const snapshot = await this.dependencies.getPlaybackState.execute({ userId });
      const partner = homeId ? this.partnerListener(homeId, userId) : null;
      return {
        ...snapshot,
        partnerListening: partner !== null,
        partnerRecordId: partner?.recordId ?? null,
      };
    });

    bindSocketHandler<{ recordId: string | null }>(
      socket,
      VINYL_SOCKET_EVENTS.listening,
      handler,
      async (payload) => {
        const { recordId } = listeningPayloadSchema.parse(payload);
        const homeId = await this.joinHome(socket, userId);
        if (!homeId) {
          return { recordId: null };
        }
        if (recordId) {
          this.listeners.set(socket.id, { userId, homeId, recordId });
        } else {
          this.listeners.delete(socket.id);
        }
        socket
          .to(this.dependencies.homeRoom(homeId))
          .emit(VINYL_SOCKET_EVENTS.presence, { userId, recordId });
        return { recordId };
      },
    );

    socket.on('disconnect', () => {
      const listener = this.listeners.get(socket.id);
      if (!listener) {
        return;
      }
      this.listeners.delete(socket.id);
      socket
        .to(this.dependencies.homeRoom(listener.homeId))
        .emit(VINYL_SOCKET_EVENTS.presence, { userId, recordId: null });
    });
  }

  /** Joins the home room. Re-checked on every sync because a couple can link mid-session. */
  private async joinHome(socket: Socket, userId: string): Promise<string | null> {
    const membership = await this.dependencies.directory.membershipFor(userId);
    const data = socketData(socket);
    const previous = data.homeId;
    if (previous && previous !== membership?.homeId) {
      await socket.leave(this.dependencies.homeRoom(previous));
    }
    if (!membership) {
      data.homeId = undefined;
      return null;
    }
    await socket.join(this.dependencies.homeRoom(membership.homeId));
    data.homeId = membership.homeId;
    return membership.homeId;
  }

  private partnerListener(homeId: string, userId: string): Listener | null {
    for (const listener of this.listeners.values()) {
      if (listener.homeId === homeId && listener.userId !== userId) {
        return listener;
      }
    }
    return null;
  }
}
