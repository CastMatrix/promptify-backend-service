import type { Logger } from 'pino';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { LocationRepository } from '@/modules/couples/domain/repositories/location-repository';
import type { BatteryRepository } from '@/modules/couples/domain/repositories/battery-repository';
import type { ChatRepository } from '@/modules/couples/domain/repositories/chat-repository';
import type { VinylRepository } from '@/modules/vinyl/domain/repositories/vinyl-repository';

export interface HomeCleanupJobData {
  homeId: string;
  requestedBy: string;
  requestedAt: string;
}

export interface HomeCleanupDeps {
  couples: CoupleRepository;
  locations: LocationRepository;
  batteries: BatteryRepository;
  chats: ChatRepository;
  vinyl: VinylRepository;
  storage: ObjectStorage | null;
}

/**
 * Purges everything a dissolved home shared, in an order that stays safe
 * when the job retries: media objects go first (rows still list their keys
 * until the purge succeeds, so a failure re-collects the same keys), then
 * database rows. Every step is idempotent. The home row itself is kept —
 * its invite code must stay retired — but its personal fields are scrubbed.
 */
export async function processHomeCleanup(
  data: HomeCleanupJobData,
  deps: HomeCleanupDeps,
  logger: Logger,
): Promise<void> {
  const { homeId } = data;

  const records = await deps.vinyl.listRecordsByHomeId(homeId);
  const mediaKeys: string[] = [];
  for (const record of records) {
    if (record.coverPhotoKey) {
      mediaKeys.push(record.coverPhotoKey);
    }
    if (record.revealPhotoKey) {
      mediaKeys.push(record.revealPhotoKey);
    }
    const tracks = await deps.vinyl.listTracks(record.id);
    for (const track of tracks) {
      mediaKeys.push(track.audioKey);
    }
  }
  if (mediaKeys.length > 0) {
    if (deps.storage) {
      await deps.storage.delete(mediaKeys);
    } else {
      logger.warn(
        { homeId, mediaKeys: mediaKeys.length },
        'home cleanup: storage unavailable, media objects orphaned',
      );
    }
  }

  await deps.vinyl.deleteSessionByHomeId(homeId);
  for (const record of records) {
    // Track rows cascade from their record at the database level.
    await deps.vinyl.deleteRecord(record.id);
  }
  await deps.locations.deleteByHomeId(homeId);
  await deps.batteries.deleteByHomeId(homeId);
  await deps.chats.deleteByHomeId(homeId);
  await deps.couples.deleteMemoriesByHomeId(homeId);
  await deps.couples.deleteQuestionsByHomeId(homeId);
  await deps.couples.deleteMilestonesByHomeId(homeId);

  const home = await deps.couples.findHomeById(homeId);
  if (home && home.status === 'unlinked') {
    await deps.couples.saveHome({
      ...home,
      creatorLastSeenAt: null,
      invitedLastSeenAt: null,
      together: false,
      kilometers: 0,
      creatorMood: null,
      invitedMood: null,
      meetupTitle: null,
      meetupAt: null,
      questionStreak: 0,
      updatedAt: new Date(),
    });
  }

  logger.info(
    { homeId, records: records.length, mediaKeys: mediaKeys.length },
    'home cleanup complete',
  );
}
