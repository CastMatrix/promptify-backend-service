import type { Socket } from 'socket.io';
import {
  bindSocketHandler,
  type SocketHandlerOptions,
} from '@/shared/presentation/realtime/socket-handler';
import {
  BATTERY_UPDATE_EVENT,
  type BatteryShare,
  type UpdateBattery,
} from '@/modules/couples/application/use-cases/battery';
import { batteryUpdatePayloadSchema } from '@/modules/couples/presentation/validators/couple.validators';

export const BATTERY_SOCKET_EVENTS = {
  update: 'battery:update',
  view: BATTERY_UPDATE_EVENT,
} as const;

/**
 * Battery check-ins. A phone reports its own level; the use case stores the
 * latest reading and pushes viewer-relative views to both members, so each
 * phone sees its partner's last known level, charging state, and freshness.
 */
export class BatteryGateway {
  constructor(
    private readonly dependencies: {
      updateBattery: UpdateBattery;
    },
  ) {}

  register(socket: Socket, userId: string, handler: SocketHandlerOptions): void {
    bindSocketHandler<BatteryShare>(
      socket,
      BATTERY_SOCKET_EVENTS.update,
      handler,
      async payload => {
        const parsed = batteryUpdatePayloadSchema.parse(payload);
        return this.dependencies.updateBattery.execute({
          userId,
          level: parsed.level,
          isCharging: parsed.isCharging,
        });
      },
    );
  }
}
