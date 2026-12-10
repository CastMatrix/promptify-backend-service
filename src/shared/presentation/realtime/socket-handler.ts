import type { Logger } from 'pino';
import type { Socket } from 'socket.io';
import { normalizeError } from '@/shared/errors/map-error';

export type AckResponse<T> =
  { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

type Ack<T> = (response: AckResponse<T>) => void;

/** Per-connection state set by the handshake auth and the gateways. */
export interface AppSocketData {
  userId: string;
  sessionId: string;
  homeId?: string | undefined;
}

export function socketData(socket: Socket): AppSocketData {
  return socket.data as AppSocketData;
}

export interface SocketHandlerOptions {
  logger: Logger;
  exposeInternalErrors: boolean;
  /** Returns false when the socket has sent too many events recently. */
  allow: (socket: Socket) => boolean;
}

/**
 * Binds an event with the same error contract as the REST API: the client's ack receives
 * either { ok: true, data } or { ok: false, error: { code, message } }.
 */
export function bindSocketHandler<T>(
  socket: Socket,
  event: string,
  options: SocketHandlerOptions,
  work: (payload: unknown) => Promise<T>,
): void {
  socket.on(event, (first: unknown, second: unknown) => {
    const payload = typeof first === 'function' ? undefined : first;
    const candidate = typeof first === 'function' ? first : second;
    const ack = typeof candidate === 'function' ? (candidate as Ack<T>) : null;

    if (!options.allow(socket)) {
      ack?.({ ok: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } });
      return;
    }

    void work(payload).then(
      (data) => ack?.({ ok: true, data }),
      (error: unknown) => {
        const appError = normalizeError(error, {
          exposeInternalMessage: options.exposeInternalErrors,
        });
        if (appError.statusCode >= 500) {
          options.logger.error({ err: error, event, socketId: socket.id }, 'socket handler failed');
        }
        ack?.({ ok: false, error: { code: appError.code, message: appError.message } });
      },
    );
  });
}

/** A fixed-window counter per socket. */
export function createSocketRateLimiter(limit: number, windowMs: number) {
  const windows = new WeakMap<Socket, { startedAt: number; count: number }>();
  return (socket: Socket): boolean => {
    const now = Date.now();
    const current = windows.get(socket);
    if (!current || now - current.startedAt >= windowMs) {
      windows.set(socket, { startedAt: now, count: 1 });
      return true;
    }
    current.count += 1;
    return current.count <= limit;
  };
}
