import { ConflictError } from '@/shared/errors/app-error';
import type { RecordView } from '@/modules/vinyl/application/views';
import type {
  PartnerNotifier,
  PresenceReader,
  RealtimePublisher,
} from '@/modules/vinyl/application/ports';
import { requireMembership, requireVisibleRecord } from '@/modules/vinyl/application/access';
import { notificationText } from '@/shared/i18n/notifications';
import type { RecordDependencies } from '@/modules/vinyl/application/use-cases/records';

export const VINYL_EVENTS = {
  recordReceived: 'vinyl:record',
  recordCompleted: 'vinyl:record-completed',
} as const;

/**
 * Sends a finished record to the partner. A live socket gets the record immediately;
 * a partner without one gets a push notification that opens the Mixtape tab.
 */
export class SendRecord {
  constructor(
    private readonly dependencies: RecordDependencies & {
      realtime: RealtimePublisher;
      presence: PresenceReader;
      notifier: PartnerNotifier;
    },
  ) {}

  async execute(input: { userId: string; recordId: string; now?: Date }): Promise<RecordView> {
    const now = input.now ?? new Date();
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    if (!membership.linked || !membership.partnerId) {
      throw new ConflictError('Link with your partner before sending a record');
    }
    const partnerId = membership.partnerId;
    const { record, tracks } = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const current = await requireVisibleRecord({
        records: this.dependencies.records,
        homeId: membership.homeId,
        recordId: input.recordId,
        userId: input.userId,
        ctx,
        lock: true,
      });
      if (current.creatorId !== input.userId) {
        throw new ConflictError('Only the person who made this record can send it');
      }
      if (current.status === 'sent') {
        throw new ConflictError('This record was already sent');
      }
      const existing = await this.dependencies.records.listTracks(current.id, ctx);
      if (existing.length === 0) {
        throw new ConflictError('Record at least one voice message before sending');
      }
      const sent = {
        ...current,
        status: 'sent' as const,
        recipientId: partnerId,
        sentAt: now,
        updatedAt: now,
      };
      await this.dependencies.records.saveRecord(sent, ctx);
      return { record: sent, tracks: existing };
    });

    const senderName =
      (await this.dependencies.directory.displayName(input.userId)) ?? 'Your partner';
    this.dependencies.realtime.toUser(partnerId, VINYL_EVENTS.recordReceived, {
      recordId: record.id,
      title: record.title,
      from: { id: input.userId, name: senderName },
      sentAt: now.toISOString(),
    });
    if (!(await this.dependencies.presence.isOnline(partnerId))) {
      const locale = (await this.dependencies.directory.locale(partnerId)) ?? undefined;
      const pushName =
        senderName === 'Your partner'
          ? notificationText(locale, 'fallback.partnerName')
          : senderName;
      await this.dependencies.notifier.notify(partnerId, {
        title: notificationText(locale, 'record.received.title', { name: pushName }),
        body: notificationText(locale, 'record.received.body', { title: record.title }),
        data: { route: 'Mixtape', recordId: record.id },
      });
    }
    return this.dependencies.presenter.detail(record, tracks, input.userId);
  }
}

/**
 * The recipient reached the end of the record. This unlocks the hidden message and photo.
 * Calling it again returns the same unlocked view.
 */
export class CompleteRecord {
  constructor(
    private readonly dependencies: RecordDependencies & { realtime: RealtimePublisher },
  ) {}

  async execute(input: { userId: string; recordId: string; now?: Date }): Promise<RecordView> {
    const now = input.now ?? new Date();
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    const { record, tracks, firstTime } = await this.dependencies.unitOfWork.execute(
      async (ctx) => {
        const current = await requireVisibleRecord({
          records: this.dependencies.records,
          homeId: membership.homeId,
          recordId: input.recordId,
          userId: input.userId,
          ctx,
          lock: true,
        });
        if (current.recipientId !== input.userId) {
          throw new ConflictError('Only the person who received this record can finish it');
        }
        const existing = await this.dependencies.records.listTracks(current.id, ctx);
        if (current.completedAt) {
          return { record: current, tracks: existing, firstTime: false };
        }
        const completed = {
          ...current,
          firstPlayedAt: current.firstPlayedAt ?? now,
          completedAt: now,
          updatedAt: now,
        };
        await this.dependencies.records.saveRecord(completed, ctx);
        return { record: completed, tracks: existing, firstTime: true };
      },
    );
    if (firstTime) {
      this.dependencies.realtime.toUser(record.creatorId, VINYL_EVENTS.recordCompleted, {
        recordId: record.id,
        title: record.title,
        completedAt: now.toISOString(),
      });
    }
    return this.dependencies.presenter.detail(record, tracks, input.userId);
  }
}
