import type { Socket } from 'socket.io';
import {
  bindSocketHandler,
  type SocketHandlerOptions,
} from '@/shared/presentation/realtime/socket-handler';
import {
  WALKIE_PRESENCE_EVENT,
  WALKIE_SIGNAL_EVENT,
  type RelayWalkieSignal,
  type SetWalkiePresence,
  type WalkieRelayResult,
} from '@/modules/couples/application/use-cases/walkie';
import { walkieSignalPayloadSchema } from '@/modules/couples/presentation/validators/couple.validators';

export { WALKIE_PRESENCE_EVENT, WALKIE_SIGNAL_EVENT };

export const WALKIE_SOCKET_EVENTS = {
  join: 'walkie:join',
  leave: 'walkie:leave',
  signal: 'walkie:signal',
} as const;

/**
 * Live walkie-talkie signaling between linked partners. Joining/leaving
 * the walkie screen is announced to the partner, and WebRTC negotiation
 * messages are relayed verbatim (plus the sender id) — the recipient is
 * always derived from the home, never named by the client.
 */
export class WalkieGateway {
  constructor(
    private readonly dependencies: {
      setPresence: SetWalkiePresence;
      relaySignal: RelayWalkieSignal;
    },
  ) {}

  register(socket: Socket, userId: string, handler: SocketHandlerOptions): void {
    const { setPresence, relaySignal } = this.dependencies;
    bindSocketHandler<WalkieRelayResult>(
      socket,
      WALKIE_SOCKET_EVENTS.join,
      handler,
      async () => setPresence.execute({ userId, present: true }),
    );
    bindSocketHandler<WalkieRelayResult>(
      socket,
      WALKIE_SOCKET_EVENTS.leave,
      handler,
      async () => setPresence.execute({ userId, present: false }),
    );
    bindSocketHandler<WalkieRelayResult>(
      socket,
      WALKIE_SOCKET_EVENTS.signal,
      handler,
      async (payload) => {
        const parsed = walkieSignalPayloadSchema.parse(payload);
        return relaySignal.execute({ userId, signal: parsed });
      },
    );
    // A killed app never sends leave; make sure the partner sees us go.
    socket.on('disconnect', () => {
      void setPresence.execute({ userId, present: false }).catch(() => undefined);
    });
  }
}
