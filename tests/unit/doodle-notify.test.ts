import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  CreateMemory,
  MEMORY_CREATED_EVENT,
} from '@/modules/couples/application/use-cases/memories';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-10T20:00:00.000Z');

const STROKES = [
  {
    id: 's1',
    color: '#ff6b6b',
    width: 6 as const,
    points: [
      { x: 1, y: 2 },
      { x: 3, y: 4 },
    ],
  },
];

function makeHome(overrides: Partial<HomeRecord> = {}): HomeRecord {
  return {
    id: HOME_ID,
    status: 'linked',
    creatorId: USER_A,
    invitedId: USER_B,
    ...overrides,
  } as unknown as HomeRecord;
}

function makeCreateMemory(options: { home: HomeRecord; partnerOnline: boolean }) {
  const sent: Array<{ userId: string; event: string; payload: unknown }> = [];
  const notifications: Array<{ userId: string; notification: unknown }> = [];
  const createMemory = new CreateMemory({
    unitOfWork: {
      execute: async (work: (ctx: never) => Promise<unknown>) => work({} as never),
    } as unknown as UnitOfWork,
    couples: {
      findActiveForUser: async () => options.home,
      insertMemory: async (memory: unknown) => memory,
    } as unknown as CoupleRepository,
    users: {
      findById: async (id: string) =>
        id === USER_A
          ? { id: USER_A, displayName: 'Asha', locale: 'en' }
          : { id: USER_B, displayName: 'Bala', locale: 'ta' },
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
    storage: {
      driver: 'local',
      createUploadUrl: async () => {
        throw new Error('unused');
      },
      createDownloadUrl: async (key: string) => `https://storage.test/${key}`,
      stat: async (key: string) => ({
        key,
        sizeBytes: 1234,
        contentType: key.includes('/voice-note/') ? 'audio/mp4' : 'image/jpeg',
      }),
      delete: async () => undefined,
    } as unknown as ObjectStorage,
    resolveMediaUrl: async (key: string) => `https://storage.test/${key}`,
  });
  return { createMemory, sent, notifications };
}

describe('CreateMemory doodle partner updates', () => {
  it('emits a live event to the online partner', async () => {
    const { createMemory, sent, notifications } = makeCreateMemory({
      home: makeHome(),
      partnerOnline: true,
    });
    const view = await createMemory.execute({
      userId: USER_A,
      kind: 'doodle',
      strokes: STROKES,
      now: NOW,
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.userId).toBe(USER_B);
    expect(sent[0]?.event).toBe(MEMORY_CREATED_EVENT);
    expect(sent[0]?.payload).toEqual(
      expect.objectContaining({
        kind: 'doodle',
        fromUserId: USER_A,
        memoryId: expect.any(String),
      }),
    );
    expect(notifications).toHaveLength(0);
    expect(view.kind).toBe('doodle');
    expect(view.title).toBe('Doodle for Bala');
    expect(view.strokes).toEqual([
      { id: 's1', color: '#FF6B6B', width: 6, points: STROKES[0]?.points },
    ]);
  });

  it('pushes a localized notification to the offline partner', async () => {
    const { createMemory, sent, notifications } = makeCreateMemory({
      home: makeHome(),
      partnerOnline: false,
    });
    await createMemory.execute({
      userId: USER_A,
      kind: 'doodle',
      strokes: STROKES,
      now: NOW,
    });
    expect(sent).toHaveLength(0);
    expect(notifications).toHaveLength(1);
    const notification = notifications[0]?.notification as {
      title: string;
      body: string;
      data: { route: string };
    };
    expect(notification.title).toContain('Asha');
    expect(notification.body).toContain('வரைந்ததை'); // Tamil partner locale
    expect(notification.data.route).toBe('Today');
  });

  it('notifies the partner for a real snap photo and signs its URL', async () => {
    const { createMemory, sent, notifications } = makeCreateMemory({
      home: makeHome(),
      partnerOnline: true,
    });
    const mediaKey = `vinyl/${HOME_ID}/snap-photo/44444444-4444-4444-8444-444444444444.jpg`;
    const view = await createMemory.execute({
      userId: USER_A,
      kind: 'snap',
      mediaKey,
      now: NOW,
    });
    expect(view.kind).toBe('snap');
    expect(view.title).toBe('Snap for Bala');
    expect(view.snap?.photoUrl).toBe(`https://storage.test/${mediaKey}`);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.payload).toEqual(expect.objectContaining({ kind: 'snap' }));
    expect(notifications).toHaveLength(0);
  });

  it('rejects a snap key scoped to another home', async () => {
    const { createMemory, sent, notifications } = makeCreateMemory({
      home: makeHome(),
      partnerOnline: true,
    });
    await expect(
      createMemory.execute({
        userId: USER_A,
        kind: 'snap',
        mediaKey:
          'vinyl/55555555-5555-4555-8555-555555555555/snap-photo/44444444-4444-4444-8444-444444444444.jpg',
        now: NOW,
      }),
    ).rejects.toThrow();
    expect(sent).toHaveLength(0);
    expect(notifications).toHaveLength(0);
  });

  it('attaches a voice note to a snap and signs its URL', async () => {
    const { createMemory } = makeCreateMemory({
      home: makeHome(),
      partnerOnline: true,
    });
    const mediaKey = `vinyl/${HOME_ID}/snap-photo/44444444-4444-4444-8444-444444444444.jpg`;
    const voiceMediaKey = `vinyl/${HOME_ID}/voice-note/66666666-6666-4666-8666-666666666666.m4a`;
    const view = await createMemory.execute({
      userId: USER_A,
      kind: 'snap',
      mediaKey,
      voiceMediaKey,
      voiceDurationMs: 7000,
      voiceWaveform: [0.2, 0.8, 0.5],
      now: NOW,
    });
    expect(view.snap?.photoUrl).toBe(`https://storage.test/${mediaKey}`);
    expect(view.snap?.voice).toEqual({
      url: `https://storage.test/${voiceMediaKey}`,
      durationMs: 7000,
      waveform: [0.2, 0.8, 0.5],
    });
  });

  it('rejects a voice key scoped to another home', async () => {
    const { createMemory } = makeCreateMemory({
      home: makeHome(),
      partnerOnline: true,
    });
    await expect(
      createMemory.execute({
        userId: USER_A,
        kind: 'snap',
        mediaKey: `vinyl/${HOME_ID}/snap-photo/44444444-4444-4444-8444-444444444444.jpg`,
        voiceMediaKey:
          'vinyl/55555555-5555-4555-8555-555555555555/voice-note/66666666-6666-4666-8666-666666666666.m4a',
        voiceDurationMs: 7000,
        now: NOW,
      }),
    ).rejects.toThrow();
  });

  it('stays quiet while the home is still pending', async () => {
    const { createMemory, sent, notifications } = makeCreateMemory({
      home: makeHome({ status: 'pending', invitedId: null }),
      partnerOnline: true,
    });
    await createMemory.execute({
      userId: USER_A,
      kind: 'doodle',
      strokes: STROKES,
      now: NOW,
    });
    expect(sent).toHaveLength(0);
    expect(notifications).toHaveLength(0);
  });
});
