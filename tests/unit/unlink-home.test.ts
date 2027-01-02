import type { Logger } from 'pino';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import { NotFoundError } from '@/shared/errors/app-error';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { BatteryRepository } from '@/modules/couples/domain/repositories/battery-repository';
import type { DecisionRepository } from '@/modules/couples/domain/repositories/decision-repository';
import type { CapsuleRepository } from '@/modules/couples/domain/repositories/capsule-repository';
import type {
  CustomOccasionRepository,
  MomentRepository,
} from '@/modules/couples/domain/repositories/moment-repository';
import type { WatchPartyRepository } from '@/modules/couples/domain/repositories/watch-party-repository';
import type { TriviaSessionRepository } from '@/modules/couples/domain/repositories/trivia-repository';
import type { TelepathySessionRepository } from '@/modules/couples/domain/repositories/telepathy-repository';
import type { ScratchSessionRepository } from '@/modules/couples/domain/repositories/scratch-repository';
import type { SplitSnapSessionRepository } from '@/modules/couples/domain/repositories/split-snap-repository';
import type { CoDrawSessionRepository } from '@/modules/couples/domain/repositories/codraw-repository';
import type { WishlistRepository } from '@/modules/couples/domain/repositories/wishlist-repository';
import type { MemoryMapRepository } from '@/modules/couples/domain/repositories/memory-map-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  HOME_UNLINKED_EVENT,
  UnlinkHome,
} from '@/modules/couples/application/use-cases/home-lifecycle';
import {
  processHomeCleanup,
  type HomeCleanupDeps,
  type HomeCleanupJobData,
} from '@/jobs/process-home-cleanup';
import type { VinylRecord } from '@/modules/vinyl/domain/types';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '99999999-9999-4999-8999-999999999999';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-10T20:00:00.000Z');

const linkedHome = {
  id: HOME_ID,
  status: 'linked',
  inviteCode: 'ABC-123',
  creatorId: USER_A,
  invitedId: USER_B,
  linkedAt: NOW,
  creatorLastSeenAt: NOW,
  invitedLastSeenAt: NOW,
  together: true,
  kilometers: 12.4,
  creatorMood: { emoji: '😊', label: 'Happy', note: null },
  invitedMood: null,
  meetupTitle: null,
  meetupAt: null,
  questionStreak: 3,
  createdAt: NOW,
  updatedAt: NOW,
} as unknown as HomeRecord;

const pendingHome = {
  ...linkedHome,
  status: 'pending',
  invitedId: null,
  linkedAt: null,
} as unknown as HomeRecord;

const silentLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  debug: () => undefined,
} as unknown as Logger;

function makeUnlinkHome(options: { home: HomeRecord | null; partnerOnline: boolean }) {
  const saved: HomeRecord[] = [];
  const deletedLocationHomes: string[] = [];
  const deletedBatteryHomes: string[] = [];
  const deletedDecisionIdeaHomes: string[] = [];
  const deletedDecisionStateHomes: string[] = [];
  const deletedDecisionSpinHomes: string[] = [];
  const deletedCapsuleHomes: string[] = [];
  const deletedMomentHomes: string[] = [];
  const deletedOccasionHomes: string[] = [];
  const deletedWatchPartyHomes: string[] = [];
  const deletedTriviaHomes: string[] = [];
  const deletedTelepathyHomes: string[] = [];
  const deletedScratchHomes: string[] = [];
  const deletedSplitSnapHomes: string[] = [];
  const deletedCoDrawHomes: string[] = [];
  const deletedWishlistHomes: string[] = [];
  const deletedMemoryMapHomes: string[] = [];
  const sent: Array<{ userId: string; event: string; payload: unknown }> = [];
  const notifications: Array<{ userId: string; notification: unknown }> = [];
  const enqueued: HomeCleanupJobData[] = [];

  const unlinkHome = new UnlinkHome({
    unitOfWork: {
      execute: async (fn: (ctx: unknown) => Promise<unknown>) => fn(undefined),
    } as unknown as UnitOfWork,
    couples: {
      findActiveForUser: async (userId: string) =>
        options.home && (userId === USER_A || userId === USER_B) ? options.home : null,
      saveHome: async (home: HomeRecord) => {
        saved.push(home);
      },
    } as unknown as CoupleRepository,
    locations: {
      deleteByHomeId: async (homeId: string) => {
        deletedLocationHomes.push(homeId);
      },
    } as unknown as HomeCleanupDeps['locations'],
    batteries: {
      deleteByHomeId: async (homeId: string) => {
        deletedBatteryHomes.push(homeId);
      },
    } as unknown as BatteryRepository,
    decisions: {
      deleteIdeasByHomeId: async (homeId: string) => {
        deletedDecisionIdeaHomes.push(homeId);
      },
      deleteStateByHomeId: async (homeId: string) => {
        deletedDecisionStateHomes.push(homeId);
      },
      deleteSpinEventsByHomeId: async (homeId: string) => {
        deletedDecisionSpinHomes.push(homeId);
      },
    } as unknown as DecisionRepository,
    capsules: {
      deleteByHomeId: async (homeId: string) => {
        deletedCapsuleHomes.push(homeId);
      },
    } as unknown as CapsuleRepository,
    moments: {
      deleteByHomeId: async (homeId: string) => {
        deletedMomentHomes.push(homeId);
      },
    } as unknown as MomentRepository,
    occasions: {
      deleteByHomeId: async (homeId: string) => {
        deletedOccasionHomes.push(homeId);
      },
    } as unknown as CustomOccasionRepository,
    watchParties: {
      deleteByHomeId: async (homeId: string) => {
        deletedWatchPartyHomes.push(homeId);
      },
    } as unknown as WatchPartyRepository,
    triviaSessions: {
      deleteByHomeId: async (homeId: string) => {
        deletedTriviaHomes.push(homeId);
      },
    } as unknown as TriviaSessionRepository,
    telepathySessions: {
      deleteByHomeId: async (homeId: string) => {
        deletedTelepathyHomes.push(homeId);
      },
    } as unknown as TelepathySessionRepository,
    scratchSessions: {
      deleteByHomeId: async (homeId: string) => {
        deletedScratchHomes.push(homeId);
      },
    } as unknown as ScratchSessionRepository,
    splitSnapSessions: {
      deleteByHomeId: async (homeId: string) => {
        deletedSplitSnapHomes.push(homeId);
      },
    } as unknown as SplitSnapSessionRepository,
    splitSnapMemories: {
      deleteByHomeId: async () => undefined,
    } as unknown as import('@/modules/couples/domain/repositories/split-snap-repository').SplitSnapMemoryRepository,
    coDrawSessions: {
      deleteByHomeId: async (homeId: string) => {
        deletedCoDrawHomes.push(homeId);
      },
    } as unknown as CoDrawSessionRepository,
    wishes: {
      deleteByHomeId: async (homeId: string) => {
        deletedWishlistHomes.push(homeId);
      },
    } as unknown as WishlistRepository,
    memoryMaps: {
      deleteByHomeId: async (homeId: string) => {
        deletedMemoryMapHomes.push(homeId);
      },
    } as unknown as MemoryMapRepository,
    users: {
      findById: async () => null,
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
    cleanupQueue: {
      enqueueCleanup: async (data: HomeCleanupJobData) => {
        enqueued.push(data);
      },
    },
  });
  return {
    unlinkHome,
    saved,
    deletedLocationHomes,
    deletedBatteryHomes,
    deletedDecisionIdeaHomes,
    deletedDecisionStateHomes,
    deletedDecisionSpinHomes,
    deletedCapsuleHomes,
    deletedMomentHomes,
    deletedOccasionHomes,
    deletedWatchPartyHomes,
    deletedTriviaHomes,
    deletedTelepathyHomes,
    deletedScratchHomes,
    deletedSplitSnapHomes,
    deletedCoDrawHomes,
    deletedWishlistHomes,
    deletedMemoryMapHomes,
    sent,
    notifications,
    enqueued,
  };
}

describe('UnlinkHome', () => {
  it('dissolves the link at once and tells both phones live', async () => {
    const rig = makeUnlinkHome({ home: linkedHome, partnerOnline: true });

    await rig.unlinkHome.execute({ userId: USER_A, now: NOW });

    expect(rig.saved).toHaveLength(1);
    expect(rig.saved[0]!.status).toBe('unlinked');
    expect(rig.deletedLocationHomes).toEqual([HOME_ID]);
    expect(rig.deletedBatteryHomes).toEqual([HOME_ID]);
    expect(rig.deletedDecisionIdeaHomes).toEqual([HOME_ID]);
    expect(rig.deletedDecisionStateHomes).toEqual([HOME_ID]);
    expect(rig.deletedDecisionSpinHomes).toEqual([HOME_ID]);
    expect(rig.deletedCapsuleHomes).toEqual([HOME_ID]);
    expect(rig.deletedMomentHomes).toEqual([HOME_ID]);
    expect(rig.deletedOccasionHomes).toEqual([HOME_ID]);
    expect(rig.deletedWatchPartyHomes).toEqual([HOME_ID]);
    expect(rig.deletedTriviaHomes).toEqual([HOME_ID]);
    expect(rig.deletedTelepathyHomes).toEqual([HOME_ID]);
    expect(rig.deletedScratchHomes).toEqual([HOME_ID]);
    expect(rig.deletedSplitSnapHomes).toEqual([HOME_ID]);
    expect(rig.deletedCoDrawHomes).toEqual([HOME_ID]);
    expect(rig.deletedWishlistHomes).toEqual([HOME_ID]);
    expect(rig.deletedMemoryMapHomes).toEqual([HOME_ID]);
    expect(rig.enqueued).toEqual([
      { homeId: HOME_ID, requestedBy: USER_A, requestedAt: NOW.toISOString() },
    ]);
    const payload = { homeId: HOME_ID, byUserId: USER_A, unlinkedAt: NOW.toISOString() };
    expect(rig.sent).toEqual([
      { userId: USER_A, event: HOME_UNLINKED_EVENT, payload },
      { userId: USER_B, event: HOME_UNLINKED_EVENT, payload },
    ]);
    expect(rig.notifications).toHaveLength(0);
  });

  it('pushes the partner when they are offline', async () => {
    const rig = makeUnlinkHome({ home: linkedHome, partnerOnline: false });

    await rig.unlinkHome.execute({ userId: USER_B, now: NOW });

    expect(rig.notifications).toEqual([
      {
        userId: USER_A,
        notification: {
          title: 'Your shared home was unlinked',
          body: 'You can start a new home or join one with an invite code.',
          data: { route: 'OnboardingInvite' },
        },
      },
    ]);
  });

  it('lets a creator cancel a pending home with no partner to notify', async () => {
    const rig = makeUnlinkHome({ home: pendingHome, partnerOnline: false });

    await rig.unlinkHome.execute({ userId: USER_A, now: NOW });

    expect(rig.saved[0]!.status).toBe('unlinked');
    expect(rig.sent).toEqual([
      {
        userId: USER_A,
        event: HOME_UNLINKED_EVENT,
        payload: { homeId: HOME_ID, byUserId: USER_A, unlinkedAt: NOW.toISOString() },
      },
    ]);
    expect(rig.notifications).toHaveLength(0);
    expect(rig.enqueued).toHaveLength(1);
  });

  it('rejects users with no home', async () => {
    const rig = makeUnlinkHome({ home: linkedHome, partnerOnline: true });

    await expect(rig.unlinkHome.execute({ userId: USER_C, now: NOW })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(rig.enqueued).toHaveLength(0);
  });
});

function makeCleanupDeps(options: {
  records: VinylRecord[];
  tracksByRecord: Record<string, string[]>;
  home: HomeRecord | null;
  storageAvailable: boolean;
}) {
  const calls: string[] = [];
  const deletedKeys: string[][] = [];
  const deletedRecords: string[] = [];
  const savedHomes: HomeRecord[] = [];
  const deps: HomeCleanupDeps = {
    couples: {
      deleteMemoriesByHomeId: async () => {
        calls.push('memories');
      },
      deleteQuestionsByHomeId: async () => {
        calls.push('questions');
      },
      deleteMilestonesByHomeId: async () => {
        calls.push('milestones');
      },
      findHomeById: async () => options.home,
      saveHome: async (home: HomeRecord) => {
        savedHomes.push(home);
        calls.push('scrub');
      },
    } as unknown as CoupleRepository,
    locations: {
      deleteByHomeId: async () => {
        calls.push('locations');
      },
    } as unknown as HomeCleanupDeps['locations'],
    batteries: {
      deleteByHomeId: async () => {
        calls.push('battery');
      },
    } as unknown as BatteryRepository,
    chats: {
      deleteByHomeId: async () => {
        calls.push('chat');
      },
    } as unknown as HomeCleanupDeps['chats'],
    vinyl: {
      listRecordsByHomeId: async () => options.records,
      listTracks: async (recordId: string) =>
        (options.tracksByRecord[recordId] ?? []).map((audioKey) => ({ audioKey })),
      deleteSessionByHomeId: async () => {
        calls.push('session');
      },
      deleteRecord: async (recordId: string) => {
        deletedRecords.push(recordId);
        calls.push('record');
      },
    } as unknown as HomeCleanupDeps['vinyl'],
    storage: options.storageAvailable
      ? {
          driver: 'local' as const,
          createUploadUrl: async () => {
            throw new Error('unused');
          },
          createDownloadUrl: async () => '',
          stat: async () => null,
          delete: async (keys: readonly string[]) => {
            deletedKeys.push([...keys]);
            calls.push('media');
          },
        }
      : null,
  };
  return { deps, calls, deletedKeys, deletedRecords, savedHomes };
}

const RECORD_1 = {
  id: 'rec-1',
  coverPhotoKey: 'cover-1',
  revealPhotoKey: 'reveal-1',
} as unknown as VinylRecord;
const RECORD_2 = {
  id: 'rec-2',
  coverPhotoKey: null,
  revealPhotoKey: null,
} as unknown as VinylRecord;
const JOB: HomeCleanupJobData = {
  homeId: HOME_ID,
  requestedBy: USER_A,
  requestedAt: NOW.toISOString(),
};

describe('processHomeCleanup', () => {
  it('purges media first, then rows, then scrubs the retained home', async () => {
    const rig = makeCleanupDeps({
      records: [RECORD_1, RECORD_2],
      tracksByRecord: { 'rec-1': ['audio-1', 'audio-2'], 'rec-2': ['audio-3'] },
      home: { ...linkedHome, status: 'unlinked' } as unknown as HomeRecord,
      storageAvailable: true,
    });

    await processHomeCleanup(JOB, rig.deps, silentLogger);

    expect(rig.deletedKeys).toEqual([['cover-1', 'reveal-1', 'audio-1', 'audio-2', 'audio-3']]);
    expect(rig.calls[0]).toBe('media');
    expect(rig.deletedRecords).toEqual(['rec-1', 'rec-2']);
    expect(rig.calls).toContain('session');
    expect(rig.calls).toContain('locations');
    expect(rig.calls).toContain('battery');
    expect(rig.calls).toContain('chat');
    expect(rig.calls).toContain('memories');
    expect(rig.calls).toContain('questions');
    expect(rig.calls).toContain('milestones');
    expect(rig.savedHomes).toHaveLength(1);
    expect(rig.savedHomes[0]!).toMatchObject({
      status: 'unlinked',
      creatorMood: null,
      invitedMood: null,
      meetupTitle: null,
      together: false,
      kilometers: 0,
      questionStreak: 0,
    });
    // The retired invite code stays so it can never be reused.
    expect(rig.savedHomes[0]!.inviteCode).toBe('ABC-123');
  });

  it('still purges rows when storage is unavailable', async () => {
    const rig = makeCleanupDeps({
      records: [RECORD_1],
      tracksByRecord: { 'rec-1': ['audio-1'] },
      home: null,
      storageAvailable: false,
    });

    await processHomeCleanup(JOB, rig.deps, silentLogger);

    expect(rig.deletedKeys).toHaveLength(0);
    expect(rig.deletedRecords).toEqual(['rec-1']);
    expect(rig.savedHomes).toHaveLength(0);
  });

  it('does not scrub a home that is somehow still linked', async () => {
    const rig = makeCleanupDeps({
      records: [],
      tracksByRecord: {},
      home: linkedHome,
      storageAvailable: true,
    });

    await processHomeCleanup(JOB, rig.deps, silentLogger);

    expect(rig.savedHomes).toHaveLength(0);
  });
});
