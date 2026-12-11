import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import { isHapticPattern, type HapticPattern } from '@/modules/couples/domain/haptic';
import { notificationText } from '@/shared/i18n/notifications';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import { partnerIdOf } from '@/modules/couples/domain/types';
import type {
  PartnerNotifier,
  PresenceReader,
  RealtimePublisher,
} from '@/modules/vinyl/application/ports';

export const HAPTIC_RECEIVED_EVENT = 'haptic:received';
export const HAPTIC_COOLDOWN_MS = 5_000;

export interface SendHapticResult {
  /** True when the partner phone received it live over the socket. */
  delivered: boolean;
}

interface UserNameReader {
  findById(userId: string): Promise<{ displayName: string; locale?: string } | null>;
}

/**
 * Sends one tactile pattern to the sender's linked partner. The recipient
 * is always derived from the home server-side — clients never name who
 * receives it. Online partners feel it immediately; offline partners get
 * a push so the feeling arrives with the notification tap.
 */
export class SendHaptic {
  private readonly lastSentAt = new Map<string, number>();

  constructor(
    private readonly dependencies: {
      couples: CoupleRepository;
      users: UserNameReader;
      publisher: RealtimePublisher;
      presence: PresenceReader;
      notifier: PartnerNotifier;
    },
  ) {}

  async execute(input: {
    userId: string;
    pattern: HapticPattern;
    now?: Date;
  }): Promise<SendHapticResult> {
    if (!isHapticPattern(input.pattern)) {
      throw new ValidationError('Request validation failed', [
        { path: 'body.pattern', message: 'Unknown haptic pattern' },
      ]);
    }
    const now = input.now ?? new Date();
    const at = now.getTime();

    const home = await this.dependencies.couples.findActiveForUser(input.userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    const partnerId = partnerIdOf(home, input.userId);
    if (!partnerId || home.status !== 'linked') {
      throw new ConflictError('Link with your partner before sending a haptic');
    }

    const last = this.lastSentAt.get(input.userId) ?? 0;
    if (at - last < HAPTIC_COOLDOWN_MS) {
      throw new ConflictError('Your haptics are resting for a moment — try again in a few seconds');
    }
    this.lastSentAt.set(input.userId, at);

    const online = await this.dependencies.presence.isOnline(partnerId);
    if (online) {
      this.dependencies.publisher.toUser(partnerId, HAPTIC_RECEIVED_EVENT, {
        pattern: input.pattern,
        fromUserId: input.userId,
        sentAt: now.toISOString(),
      });
      return { delivered: true };
    }

    const sender = await this.dependencies.users.findById(input.userId);
    const partner = await this.dependencies.users.findById(partnerId);
    const locale = partner?.locale;
    const senderName = sender?.displayName ?? notificationText(locale, 'fallback.partnerName');
    await this.dependencies.notifier.notify(partnerId, {
      title: notificationText(locale, `haptic.${input.pattern}.title`, {
        name: senderName,
      }),
      body: notificationText(locale, `haptic.${input.pattern}.body`),
      data: { route: 'Play' },
    });
    return { delivered: false };
  }
}
