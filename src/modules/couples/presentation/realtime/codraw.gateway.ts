import type { Socket } from 'socket.io';
import {
  bindSocketHandler,
  type SocketHandlerOptions,
} from '@/shared/presentation/realtime/socket-handler';
import type {
  EndCoDrawLive,
  RelayCoDrawLive,
  SetCoDrawPresence,
} from '@/modules/couples/application/use-cases/codraw';
import { codrawLivePayloadSchema } from '@/modules/couples/presentation/validators/couple.validators';

export const CODRAW_SOCKET_EVENTS = {
  join: 'codraw:join',
  leave: 'codraw:leave',
  live: 'codraw:live',
  liveEnd: 'codraw:live-end',
} as const;

/**
 * Live co-draw between linked partners. Join/leave announce who is on the
 * board. In-progress points are relayed to the partner only; finished
 * strokes are persisted over REST.
 */
export class CoDrawGateway {
  constructor(
    private readonly dependencies: {
      setPresence: SetCoDrawPresence;
      relayLive: RelayCoDrawLive;
      endLive: EndCoDrawLive;
    },
  ) {}

  register(
    socket: Socket,
    userId: string,
    handler: SocketHandlerOptions,
    liveHandler: SocketHandlerOptions,
  ): void {
    const { setPresence, relayLive, endLive } = this.dependencies;
    bindSocketHandler(socket, CODRAW_SOCKET_EVENTS.join, handler, async () =>
      setPresence.execute({ userId, present: true }),
    );
    bindSocketHandler(socket, CODRAW_SOCKET_EVENTS.leave, handler, async () =>
      setPresence.execute({ userId, present: false }),
    );
    bindSocketHandler(socket, CODRAW_SOCKET_EVENTS.live, liveHandler, async payload => {
      const parsed = codrawLivePayloadSchema.parse(payload);
      return relayLive.execute({ userId, stroke: parsed });
    });
    bindSocketHandler(socket, CODRAW_SOCKET_EVENTS.liveEnd, handler, async () =>
      endLive.execute({ userId }),
    );
    socket.on('disconnect', () => {
      void setPresence.execute({ userId, present: false }).catch(() => undefined);
      void endLive.execute({ userId }).catch(() => undefined);
    });
  }
}
