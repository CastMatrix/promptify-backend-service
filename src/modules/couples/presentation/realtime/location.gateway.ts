import type { Socket } from 'socket.io';
import {
  bindSocketHandler,
  type SocketHandlerOptions,
} from '@/shared/presentation/realtime/socket-handler';
import {
  DISTANCE_UPDATE_EVENT,
  type DistanceView,
  type LocationViews,
  type StopSharing,
  type UpdateLocation,
  type UpdateLocationResult,
} from '@/modules/couples/application/use-cases/location';
import { locationUpdatePayloadSchema } from '@/modules/couples/presentation/validators/couple.validators';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const LOCATION_SOCKET_EVENTS = {
  update: 'location:update',
  stop: 'location:stop',
  distance: DISTANCE_UPDATE_EVENT,
} as const;

/**
 * Live distance sharing. A phone reports its own fix; the use case validates
 * the caller belongs to a home, stores only the latest fix, and pushes a
 * viewer-relative distance view to both members. Coordinates are never
 * relayed — only the distance, the partner's city, and freshness travel.
 */
export class LocationGateway {
  constructor(
    private readonly dependencies: {
      updateLocation: UpdateLocation;
      stopSharing: StopSharing;
      views: LocationViews;
      publisher: RealtimePublisher;
    },
  ) {}

  register(socket: Socket, userId: string, handler: SocketHandlerOptions): void {
    bindSocketHandler<UpdateLocationResult>(
      socket,
      LOCATION_SOCKET_EVENTS.update,
      handler,
      async payload => {
        const parsed = locationUpdatePayloadSchema.parse(payload);
        const result = await this.dependencies.updateLocation.execute({
          userId,
          latitude: parsed.latitude,
          longitude: parsed.longitude,
          accuracyMeters: parsed.accuracy ?? null,
        });
        if (!result.stored) {
          handler.logger.warn(
            {
              userId,
              reason: result.reason,
              accuracyMeters: parsed.accuracy ?? null,
            },
            'location fix not stored',
          );
        }
        return result;
      },
    );

    bindSocketHandler<DistanceView>(socket, LOCATION_SOCKET_EVENTS.stop, handler, async () =>
      this.dependencies.stopSharing.execute({ userId }),
    );

    // Presence is part of the distance view: refresh both members when this
    // socket connects or goes away so the online flag stays truthful.
    void this.broadcastFor(userId).catch((error: unknown) => {
      handler.logger.warn({ err: error, userId }, 'location presence refresh failed');
    });
    socket.on('disconnect', () => {
      void this.broadcastFor(userId).catch((error: unknown) => {
        handler.logger.warn({ err: error, userId }, 'location presence refresh failed');
      });
    });
  }

  private async broadcastFor(userId: string): Promise<void> {
    const { views, publisher } = this.dependencies;
    const home = await views.requireHome(userId);
    const memberViews = await views.viewsForHome(home, new Date());
    for (const [memberId, view] of memberViews) {
      publisher.toUser(memberId, DISTANCE_UPDATE_EVENT, view);
    }
  }
}
