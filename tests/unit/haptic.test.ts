import {
  HAPTIC_PATTERN_INFO,
  HAPTIC_PATTERNS,
  isHapticPattern,
} from '@/modules/couples/domain/haptic';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { HAPTIC_RECEIVED_EVENT, SendHaptic } from '@/modules/couples/application/use-cases/haptic';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-10T20:00:00.000Z');

const linkedHome = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

const pendingHome = {
  id: HOME_ID,
  status: 'pending',
  creatorId: USER_A,
  invitedId: null,
} as unknown as HomeRecord;

function makeSendHaptic(options: {
  home: HomeRecord | null;
  partnerOnline: boolean;
  senderName?: string | null;
}) {
  const sent: Array<{ userId: string; event: string; payload: unknown }> = [];
  const notifications: Array<{ userId: string; notification: unknown }> = [];
  const sendHaptic = new SendHaptic({
    couples: {
      findActiveForUser: async () => options.home,
    } as unknown as CoupleRepository,
    users: {
      findById: async () =>
        options.senderName === null ? null : { displayName: options.senderName ?? 'Asha' },
    },
    publisher: {
      toHome: () => undefined,
      toUser: (userId: string, event: string, payload: unknown) => {
        sent.push({ userId, event, payload });
      },
    },
    presence: { isOnline: async () => options.partnerOnline },
    notifier: {
      notify: async (userId: string, notification: unknown) => {
        notifications.push({ userId, notification });
      },
    },
  });
  return { sendHaptic, sent, notifications };
}

describe('haptic catalog', () => {
  it('has info for exactly the eight patterns', () => {
    expect(HAPTIC_PATTERNS).toHaveLength(8);
    expect(Object.keys(HAPTIC_PATTERN_INFO).sort()).toEqual([...HAPTIC_PATTERNS].sort());
  });

  it('guards unknown values', () => {
    expect(isHapticPattern('heartbeat')).toBe(true);
    expect(isHapticPattern('sparkle')).toBe(false);
    expect(isHapticPattern(undefined)).toBe(false);
    expect(isHapticPattern(42)).toBe(false);
  });
});

describe('SendHaptic', () => {
  it('delivers live to the linked partner socket', async () => {
    const { sendHaptic, sent, notifications } = makeSendHaptic({
      home: linkedHome,
      partnerOnline: true,
    });

    const result = await sendHaptic.execute({ userId: USER_A, pattern: 'kiss', now: NOW });

    expect(result).toEqual({ delivered: true });
    expect(sent).toEqual([
      {
        userId: USER_B,
        event: HAPTIC_RECEIVED_EVENT,
        payload: { pattern: 'kiss', fromUserId: USER_A, sentAt: NOW.toISOString() },
      },
    ]);
    expect(notifications).toHaveLength(0);
  });

  it('falls back to a push when the partner is offline', async () => {
    const { sendHaptic, sent, notifications } = makeSendHaptic({
      home: linkedHome,
      partnerOnline: false,
    });

    const result = await sendHaptic.execute({
      userId: USER_A,
      pattern: 'good_night',
      now: NOW,
    });

    expect(result).toEqual({ delivered: false });
    expect(sent).toHaveLength(0);
    expect(notifications).toEqual([
      {
        userId: USER_B,
        notification: {
          title: 'Asha sent you a Good Night 🌙',
          body: 'Sleep well. I am here.',
          data: { route: 'Play' },
        },
      },
    ]);
  });

  it('enforces the five-second cooldown per sender', async () => {
    const { sendHaptic } = makeSendHaptic({ home: linkedHome, partnerOnline: true });

    await sendHaptic.execute({ userId: USER_A, pattern: 'hug', now: NOW });
    await expect(
      sendHaptic.execute({
        userId: USER_A,
        pattern: 'hug',
        now: new Date(NOW.getTime() + 4_000),
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    const later = await sendHaptic.execute({
      userId: USER_A,
      pattern: 'hug',
      now: new Date(NOW.getTime() + 6_000),
    });
    expect(later).toEqual({ delivered: true });
  });

  it('rejects unknown patterns', async () => {
    const { sendHaptic } = makeSendHaptic({ home: linkedHome, partnerOnline: true });

    await expect(
      sendHaptic.execute({
        userId: USER_A,
        pattern: 'sparkle' as never,
        now: NOW,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects senders without a home', async () => {
    const { sendHaptic } = makeSendHaptic({ home: null, partnerOnline: true });

    await expect(
      sendHaptic.execute({ userId: USER_A, pattern: 'heartbeat', now: NOW }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it('rejects senders whose home is still pending', async () => {
    const { sendHaptic } = makeSendHaptic({ home: pendingHome, partnerOnline: true });

    await expect(
      sendHaptic.execute({ userId: USER_A, pattern: 'heartbeat', now: NOW }),
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
