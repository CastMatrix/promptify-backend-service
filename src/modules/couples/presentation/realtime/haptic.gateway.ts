import type { Socket } from 'socket.io';
import {
  bindSocketHandler,
  type SocketHandlerOptions,
} from '@/shared/presentation/realtime/socket-handler';
import {
  HAPTIC_RECEIVED_EVENT,
  type SendHaptic,
  type SendHapticResult,
} from '@/modules/couples/application/use-cases/haptic';
import { hapticSendPayloadSchema } from '@/modules/couples/presentation/validators/couple.validators';

export { HAPTIC_RECEIVED_EVENT };

export const HAPTIC_SOCKET_EVENTS = {
  send: 'haptic:send',
  received: HAPTIC_RECEIVED_EVENT,
} as const;

/**
 * Tactile messages between linked partners. The sender names only the
 * pattern; the use case derives the recipient from the home, delivers
 * live over the partner's socket, or falls back to a push when offline.
 */
export class HapticGateway {
  constructor(private readonly dependencies: { sendHaptic: SendHaptic }) {}

  register(socket: Socket, userId: string, handler: SocketHandlerOptions): void {
    bindSocketHandler<SendHapticResult>(
      socket,
      HAPTIC_SOCKET_EVENTS.send,
      handler,
      async (payload) => {
        const parsed = hapticSendPayloadSchema.parse(payload);
        return this.dependencies.sendHaptic.execute({
          userId,
          pattern: parsed.pattern,
        });
      },
    );
  }
}
