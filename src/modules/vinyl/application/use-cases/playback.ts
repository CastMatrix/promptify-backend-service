import { NotFoundError } from '@/shared/errors/app-error';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import { applyPlaybackCommand, type PlaybackCommand } from '@/modules/vinyl/domain/playback';
import { canPlayTogether } from '@/modules/vinyl/domain/policy';
import type { VinylRepository } from '@/modules/vinyl/domain/repositories/vinyl-repository';
import type {
  HomeDirectory,
  PartnerNotifier,
  PresenceReader,
  RealtimePublisher,
  Throttle,
} from '@/modules/vinyl/application/ports';
import { presentPlayback, type PlaybackStateView } from '@/modules/vinyl/application/views';
import { notificationText } from '@/shared/i18n/notifications';
import { requireMembership } from '@/modules/vinyl/application/access';

const PLAY_PUSH_WINDOW_SECONDS = 30 * 60;

export interface PlaybackSnapshot {
  session: PlaybackStateView | null;
  serverTime: number;
}

export type PlaybackBroadcast = PlaybackStateView & { event: string };

/** Current turntable state for the caller's home. Used on reconnect to resync. */
export class GetPlaybackState {
  constructor(
    private readonly dependencies: { records: VinylRepository; directory: HomeDirectory },
  ) {}

  async execute(input: { userId: string; now?: Date }): Promise<PlaybackSnapshot> {
    const now = input.now ?? new Date();
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    const session = await this.dependencies.records.findSession(membership.homeId);
    if (!session) {
      return { session: null, serverTime: now.getTime() };
    }
    const record = await this.dependencies.records.findRecord(membership.homeId, session.recordId);
    if (!record || !canPlayTogether(record, input.userId)) {
      return { session: null, serverTime: now.getTime() };
    }
    const tracks = await this.dependencies.records.listTracks(record.id);
    return { session: presentPlayback(session, tracks, now), serverTime: now.getTime() };
  }
}

/**
 * One partner moved the needle, paused, flipped the side, and so on. The new state is
 * stored (so an offline partner resyncs later) and broadcast to the home with the server
 * timestamp both phones schedule against.
 */
export class ApplyPlaybackCommand {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      records: VinylRepository;
      directory: HomeDirectory;
      realtime: RealtimePublisher;
      presence: PresenceReader;
      notifier: PartnerNotifier;
      throttle: Throttle;
    },
  ) {}

  async execute(input: {
    userId: string;
    command: PlaybackCommand;
    originSocketId?: string;
    now?: Date;
  }): Promise<PlaybackStateView> {
    const now = input.now ?? new Date();
    const membership = await requireMembership(this.dependencies.directory, input.userId);

    const { state, title } = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const record = await this.dependencies.records.findRecord(
        membership.homeId,
        input.command.recordId,
        ctx,
        true,
      );
      if (!record || !canPlayTogether(record, input.userId)) {
        throw new NotFoundError('Record not found');
      }
      const tracks = await this.dependencies.records.listTracks(record.id, ctx);
      const previous = await this.dependencies.records.findSession(membership.homeId, ctx, true);
      const next = applyPlaybackCommand({
        previous,
        command: input.command,
        tracks,
        homeId: membership.homeId,
        userId: input.userId,
        now,
      });
      await this.dependencies.records.saveSession(next, ctx);
      if (
        record.recipientId === input.userId &&
        !record.firstPlayedAt &&
        next.status === 'playing'
      ) {
        await this.dependencies.records.saveRecord(
          { ...record, firstPlayedAt: now, updatedAt: now },
          ctx,
        );
      }
      return { state: presentPlayback(next, tracks, now), title: record.title };
    });

    const broadcast: PlaybackBroadcast = { event: `vinyl:${input.command.type}`, ...state };
    this.dependencies.realtime.toHome(
      membership.homeId,
      broadcast.event,
      broadcast,
      input.originSocketId,
    );

    if (input.command.type === 'play' && membership.partnerId) {
      await this.invitePartner(membership.homeId, membership.partnerId, input.userId, state, title);
    }
    return state;
  }

  private async invitePartner(
    homeId: string,
    partnerId: string,
    userId: string,
    state: PlaybackStateView,
    title: string,
  ): Promise<void> {
    if (await this.dependencies.presence.isOnline(partnerId)) {
      return;
    }
    const fresh = await this.dependencies.throttle.acquire(
      `vinyl:play-push:${homeId}:${state.recordId}`,
      PLAY_PUSH_WINDOW_SECONDS,
    );
    if (!fresh) {
      return;
    }
    const locale = (await this.dependencies.directory.locale(partnerId)) ?? undefined;
    const name =
      (await this.dependencies.directory.displayName(userId)) ??
      notificationText(locale, 'fallback.partnerName');
    await this.dependencies.notifier.notify(partnerId, {
      title: notificationText(locale, 'record.playing.title', { name }),
      body: notificationText(locale, 'record.playing.body', { title }),
      data: { route: 'Mixtape', recordId: state.recordId, action: 'listen-together' },
    });
  }
}
