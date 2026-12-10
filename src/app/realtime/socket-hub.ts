import type { Server } from 'socket.io';
import type { PresenceReader, RealtimePublisher } from '@/modules/vinyl/application/ports';

export const userRoom = (userId: string): string => `user:${userId}`;
export const homeRoom = (homeId: string): string => `home:${homeId}`;

/**
 * The application's handle on Socket.IO. Use cases publish through it before the server
 * exists (tests, workers); events are dropped until a server is attached.
 */
export class SocketIoHub implements RealtimePublisher, PresenceReader {
  private io: Server | null = null;

  attach(io: Server): void {
    this.io = io;
  }

  toHome(homeId: string, event: string, payload: unknown, exceptSocketId?: string): void {
    if (!this.io) {
      return;
    }
    const target = this.io.to(homeRoom(homeId));
    (exceptSocketId ? target.except(exceptSocketId) : target).emit(event, payload);
  }

  toUser(userId: string, event: string, payload: unknown): void {
    this.io?.to(userRoom(userId)).emit(event, payload);
  }

  async isOnline(userId: string): Promise<boolean> {
    if (!this.io) {
      return false;
    }
    const sockets = await this.io.in(userRoom(userId)).fetchSockets();
    return sockets.length > 0;
  }

  /** Disconnects every client so the HTTP server can finish closing. */
  close(): void {
    if (!this.io) {
      return;
    }
    const io = this.io;
    this.io = null;
    io.disconnectSockets(true);
    io.engine.close();
  }
}
