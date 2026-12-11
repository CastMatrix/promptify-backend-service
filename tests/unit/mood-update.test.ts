import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  MOOD_UPDATED_EVENT,
  UpdateMood,
} from '@/modules/couples/application/use-cases/home-lifecycle';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-10T20:00:00.000Z');

function makeHome(overrides: Partial<HomeRecord> = {}): HomeRecord {
  return {
    id: HOME_ID,
    status: 'linked',
    inviteCode: 'ABC-123',
    creatorId: USER_A,
    invitedId: USER_B,
    linkedAt: NOW,
    creatorMood: null,
    invitedMood: null,
    creatorLastSeenAt: null,
    invitedLastSeenAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  } as unknown as HomeRecord;
}

function makeUpdateMood(options: { home: HomeRecord; partnerOnline: boolean }) {
  const sent: Array<{ userId: string; event: string; payload: unknown }> = [];
  const notifications: Array<{ userId: string; notification: unknown }> = [];
  const savedMemories: unknown[] = [];
  const updateMood = new UpdateMood({
    unitOfWork: {
      execute: async (work: (ctx: never) => Promise<unknown>) => work({} as never),
    } as unknown as UnitOfWork,
    couples: {
      findActiveForUser: async () => options.home,
      saveHome: async () => undefined,
      insertMemory: async (memory: unknown) => {
        savedMemories.push(memory);
        return memory;
      },
    } as unknown as CoupleRepository,
    users: {
      findById: async (id: string) =>
        id === USER_A
          ? { id: USER_A, displayName: 'Asha', locale: 'en', avatarKey: null }
          : { id: USER_B, displayName: 'Bala', locale: 'ta', avatarKey: null },
    } as unknown as UserRepository,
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
  return { updateMood, sent, notifications, savedMemories };
}

describe('UpdateMood partner updates', () => {
  it('emits a live event to the online partner', async () => {
    const { updateMood, sent, notifications } = makeUpdateMood({
      home: makeHome(),
      partnerOnline: true,
    });
    const view = await updateMood.execute({
      userId: USER_A,
      emoji: '😴',
      label: 'Sleepy',
      note: 'early night',
      now: NOW,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.userId).toBe(USER_B);
    expect(sent[0]?.event).toBe(MOOD_UPDATED_EVENT);
    expect(sent[0]?.payload).toEqual({
      fromUserId: USER_A,
      mood: { emoji: '😴', label: 'Sleepy', note: 'early night' },
    });
    expect(notifications).toHaveLength(0);
    expect(view.moods.yours).toEqual({
      emoji: '😴',
      label: 'Sleepy',
      note: 'early night',
    });
    expect(view.moods.partner).toBeNull();
  });

  it('pushes a localized notification to the offline partner', async () => {
    const { updateMood, sent, notifications } = makeUpdateMood({
      home: makeHome(),
      partnerOnline: false,
    });
    await updateMood.execute({
      userId: USER_A,
      emoji: '💼',
      label: 'Busy',
      now: NOW,
    });
    expect(sent).toHaveLength(0);
    expect(notifications).toHaveLength(1);
    expect(notifications[0]?.userId).toBe(USER_B);
    const notification = notifications[0]?.notification as {
      title: string;
      body: string;
      data: { route: string };
    };
    expect(notification.title).toContain('Asha');
    expect(notification.body).toContain('💼');
    expect(notification.body).toContain('பிஸி'); // Tamil (partner locale) label
    expect(notification.data.route).toBe('Today');
  });

  it('stays quiet while the home is still pending', async () => {
    const { updateMood, sent, notifications } = makeUpdateMood({
      home: makeHome({ status: 'pending', invitedId: null }),
      partnerOnline: true,
    });
    await updateMood.execute({
      userId: USER_A,
      emoji: '🥰',
      label: 'Miss u',
      now: NOW,
    });
    expect(sent).toHaveLength(0);
    expect(notifications).toHaveLength(0);
  });
});
