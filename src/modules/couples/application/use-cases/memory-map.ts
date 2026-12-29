import { randomUUID } from 'node:crypto';
import { NotFoundError, ValidationError } from '@/shared/errors/app-error';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { MemoryMapRepository } from '@/modules/couples/domain/repositories/memory-map-repository';
import type { MomentRepository } from '@/modules/couples/domain/repositories/moment-repository';
import type { SpecialMomentRecord } from '@/modules/couples/domain/moment';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { partnerIdOf } from '@/modules/couples/domain/types';
import {
  MAP_LIMITS,
  canEditMapMemory,
  canSeeMapMemory,
  inBounds,
  matchesFilter,
  normalizeBounds,
  normalizeCoordinate,
  normalizeLocationSource,
  normalizeMemoryDate,
  normalizeTitle,
  normalizeVisibility,
  optionalText,
  ownershipOf,
  requirePairedCoordinates,
  samePlace,
  type MapFilter,
  type MapJourneyRecord,
  type MapLocationSource,
  type MapMediaType,
  type MapMemoryMediaRecord,
  type MapMemoryRecord,
  type MapOwnership,
  type MapVisibility,
} from '@/modules/couples/domain/memory-map';
import { mediaKeyBelongsTo } from '@/modules/vinyl/domain/media-key';
import type {
  PartnerNotifier,
  PresenceReader,
  RealtimePublisher,
} from '@/modules/vinyl/application/ports';
import { notificationText } from '@/shared/i18n/notifications';
import type { PlaceDetails } from '@/modules/couples/infrastructure/adapters/nominatim-geocoder';

export const MEMORY_MAP_UPDATE_EVENT = 'partner:memory-map:update';

type MediaUrlResolver = (key: string) => Promise<string | null>;

export interface PlaceGeocoder {
  reversePlace(latitude: number, longitude: number): Promise<PlaceDetails | null>;
  searchPlaces(query: string): Promise<PlaceDetails[]>;
}

export interface MapMediaView {
  id: string;
  url: string | null;
  mediaType: MapMediaType;
  capturedAt: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface MapMemoryView {
  id: string;
  title: string;
  description: string | null;
  visibility: MapVisibility;
  ownership: MapOwnership;
  mine: boolean;
  canEdit: boolean;
  memoryDate: string;
  capturedAt: string | null;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  placeName: string | null;
  formattedAddress: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  locationSource: MapLocationSource | null;
  collection: string | null;
  coverUrl: string | null;
  media: MapMediaView[];
  voiceUrl: string | null;
  voiceDurationMs: number | null;
  source?: 'map' | 'moment';
  momentId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MapMemoryDetailView extends MapMemoryView {
  related: MapMemoryView[];
}

export interface MapJourneyView {
  id: string;
  title: string;
  description: string | null;
  mine: boolean;
  stops: MapMemoryView[];
  createdAt: string;
}

export interface MemoryMapBoardView {
  memories: MapMemoryView[];
  journeys: MapJourneyView[];
  counts: { all: number; mine: number; partner: number; ours: number };
  nearbyReminders: boolean;
}

export interface ReliveDayView {
  date: string;
  yearsAgo: number | null;
  memories: MapMemoryView[];
}

interface MapWriteInput {
  title?: unknown;
  description?: unknown;
  visibility?: unknown;
  memoryDate?: unknown;
  capturedAt?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  altitude?: unknown;
  placeName?: unknown;
  formattedAddress?: unknown;
  city?: unknown;
  region?: unknown;
  country?: unknown;
  locationSource?: unknown;
  collection?: unknown;
  media?: unknown;
  voiceMediaKey?: unknown;
  voiceDurationMs?: unknown;
}

interface MediaDraft {
  mediaKey: string;
  mediaType: MapMediaType;
  capturedAt: Date | null;
  latitude: number | null;
  longitude: number | null;
  metadataAvailable: boolean;
}

function asDate(value: unknown): Date | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  if (typeof value !== 'string') {
    throw new ValidationError('capturedAt must be an ISO date');
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError('capturedAt is invalid');
  }
  return date;
}

function mediaDrafts(value: unknown): MediaDraft[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value)) {
    throw new ValidationError('media must be a list');
  }
  if (value.length > MAP_LIMITS.mediaMax) {
    throw new ValidationError(`A memory can hold at most ${MAP_LIMITS.mediaMax} files`);
  }
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') {
      throw new ValidationError(`media[${index}] is invalid`);
    }
    const record = item as Record<string, unknown>;
    if (typeof record.mediaKey !== 'string' || record.mediaKey.trim().length === 0) {
      throw new ValidationError('mediaKey is required');
    }
    const mediaType = record.mediaType === 'video' ? 'video' : 'photo';
    const latitude = normalizeCoordinate(record.latitude, 'latitude');
    const longitude = normalizeCoordinate(record.longitude, 'longitude');
    requirePairedCoordinates(latitude, longitude);
    return {
      mediaKey: record.mediaKey.trim(),
      mediaType,
      capturedAt: asDate(record.capturedAt),
      latitude,
      longitude,
      metadataAvailable: record.metadataAvailable === true,
    };
  });
}

function wrapDomain<T>(work: () => T): T {
  try {
    return work();
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : 'Invalid memory');
  }
}

export class MemoryMapViews {
  constructor(
    private readonly dependencies: {
      maps: MemoryMapRepository;
      couples: CoupleRepository;
      moments?: MomentRepository;
      resolveMediaUrl?: MediaUrlResolver;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async requireVisibleMemory(
    home: HomeRecord,
    userId: string,
    memoryId: string,
  ): Promise<MapMemoryRecord> {
    const memory = await this.dependencies.maps.findMemory(memoryId);
    if (!memory || memory.homeId !== home.id || !canSeeMapMemory(memory, userId)) {
      throw new NotFoundError('Memory not found');
    }
    return memory;
  }

  async boardFor(
    userId: string,
    filter: MapFilter = 'all',
    bounds = null as ReturnType<typeof normalizeBounds>,
  ): Promise<MemoryMapBoardView> {
    const home = await this.requireHome(userId);
    return this.boardForHome(home, userId, filter, bounds);
  }

  async boardForHome(
    home: HomeRecord,
    userId: string,
    filter: MapFilter,
    bounds: ReturnType<typeof normalizeBounds>,
  ): Promise<MemoryMapBoardView> {
    const records = (await this.dependencies.maps.listMemories(home.id)).filter((memory) =>
      canSeeMapMemory(memory, userId),
    );
    const visible = records.filter((memory) => matchesFilter(memory, userId, filter));
    const located = bounds
      ? visible.filter(
          (memory) =>
            memory.latitude !== null &&
            memory.longitude !== null &&
            inBounds(memory.latitude, memory.longitude, bounds),
        )
      : visible;
    const media = await this.dependencies.maps.listMedia(located.map((memory) => memory.id));
    const mapMemories = await Promise.all(
      located.map((memory) => this.present(memory, userId, media)),
    );

    const pinnedMoments = this.dependencies.moments
      ? (await this.dependencies.moments.listByHomeId(home.id)).filter(
          (moment) => moment.latitude !== null && moment.longitude !== null,
        )
      : [];
    const visibleMoments =
      filter === 'all' || filter === 'ours'
        ? pinnedMoments.filter(
            (moment) =>
              !bounds ||
              inBounds(moment.latitude as number, moment.longitude as number, bounds),
          )
        : [];
    const momentMemories = await Promise.all(
      visibleMoments.map((moment) => this.presentMoment(moment, userId)),
    );
    const memories = [...mapMemories, ...momentMemories].sort((a, b) =>
      b.memoryDate.localeCompare(a.memoryDate),
    );
    const journeys = await this.journeysFor(home, userId, records);
    const prefs = await this.dependencies.maps.findPrefs(userId);
    return {
      memories,
      journeys,
      counts: {
        all: records.length + pinnedMoments.length,
        mine: records.filter((memory) => ownershipOf(memory, userId) === 'mine').length,
        partner: records.filter((memory) => ownershipOf(memory, userId) === 'partner').length,
        ours:
          records.filter((memory) => ownershipOf(memory, userId) === 'ours').length +
          pinnedMoments.length,
      },
      nearbyReminders: prefs?.nearbyReminders === true,
    };
  }

  private async presentMoment(
    moment: SpecialMomentRecord,
    userId: string,
  ): Promise<MapMemoryView> {
    const attachments =
      moment.gallery.length > 0
        ? moment.gallery
        : moment.mediaKey && moment.mediaType
          ? [{ mediaKey: moment.mediaKey, mediaType: moment.mediaType }]
          : [];
    const media: MapMediaView[] = await Promise.all(
      attachments.map(async (item, index) => ({
        id: `${moment.id}:${index}`,
        url: this.dependencies.resolveMediaUrl
          ? await this.dependencies.resolveMediaUrl(item.mediaKey)
          : null,
        mediaType: item.mediaType,
        capturedAt: item.capturedAt ?? null,
        latitude: item.latitude ?? null,
        longitude: item.longitude ?? null,
      })),
    );
    return {
      id: moment.id,
      title: moment.title,
      description: moment.note,
      visibility: 'shared',
      ownership: 'ours',
      mine: moment.authorUserId === userId,
      canEdit: false,
      memoryDate: moment.occurredAt.toISOString().slice(0, 10),
      capturedAt: moment.capturedAt ? moment.capturedAt.toISOString() : null,
      latitude: moment.latitude,
      longitude: moment.longitude,
      altitude: null,
      placeName: moment.locationName,
      formattedAddress: null,
      city: null,
      region: null,
      country: null,
      locationSource: moment.locationSource ?? 'photo_exif',
      collection: moment.occasionLabel,
      coverUrl: media.find((item) => item.mediaType === 'photo')?.url ?? media[0]?.url ?? null,
      media,
      voiceUrl: null,
      voiceDurationMs: null,
      source: 'moment',
      momentId: moment.id,
      createdAt: moment.createdAt.toISOString(),
      updatedAt: moment.updatedAt.toISOString(),
    };
  }

  async viewsForHome(home: HomeRecord): Promise<Map<string, MemoryMapBoardView>> {
    const views = new Map<string, MemoryMapBoardView>();
    views.set(home.creatorId, await this.boardForHome(home, home.creatorId, 'all', null));
    if (home.invitedId) {
      views.set(home.invitedId, await this.boardForHome(home, home.invitedId, 'all', null));
    }
    return views;
  }

  async detailFor(userId: string, memoryId: string): Promise<MapMemoryDetailView> {
    const home = await this.requireHome(userId);
    const memory = await this.requireVisibleMemory(home, userId, memoryId);
    const media = await this.dependencies.maps.listMedia([memory.id]);
    const view = await this.present(memory, userId, media);
    const others = (await this.dependencies.maps.listMemories(home.id)).filter(
      (entry) => entry.id !== memory.id && canSeeMapMemory(entry, userId) && samePlace(entry, memory),
    );
    const relatedMedia = await this.dependencies.maps.listMedia(others.map((entry) => entry.id));
    return {
      ...view,
      related: await Promise.all(others.map((entry) => this.present(entry, userId, relatedMedia))),
    };
  }

  async present(
    memory: MapMemoryRecord,
    userId: string,
    media: MapMemoryMediaRecord[],
  ): Promise<MapMemoryView> {
    const items = media.filter((item) => item.memoryId === memory.id);
    const resolved = await Promise.all(
      items.map(async (item) => ({
        id: item.id,
        url: this.dependencies.resolveMediaUrl
          ? await this.dependencies.resolveMediaUrl(item.mediaKey)
          : null,
        mediaType: item.mediaType,
        capturedAt: item.capturedAt ? item.capturedAt.toISOString() : null,
        latitude: item.latitude,
        longitude: item.longitude,
      })),
    );
    const voiceUrl =
      memory.voiceMediaKey && this.dependencies.resolveMediaUrl
        ? await this.dependencies.resolveMediaUrl(memory.voiceMediaKey)
        : null;
    return {
      id: memory.id,
      title: memory.title,
      description: memory.description,
      visibility: memory.visibility,
      ownership: ownershipOf(memory, userId),
      mine: memory.createdBy === userId,
      canEdit: canEditMapMemory(memory, userId),
      memoryDate: memory.memoryDate,
      capturedAt: memory.capturedAt ? memory.capturedAt.toISOString() : null,
      latitude: memory.latitude,
      longitude: memory.longitude,
      altitude: memory.altitude,
      placeName: memory.placeName,
      formattedAddress: memory.formattedAddress,
      city: memory.city,
      region: memory.region,
      country: memory.country,
      locationSource: memory.locationSource,
      collection: memory.collection,
      coverUrl: resolved[0]?.url ?? null,
      media: resolved,
      voiceUrl,
      voiceDurationMs: memory.voiceDurationMs,
      createdAt: memory.createdAt.toISOString(),
      updatedAt: memory.updatedAt.toISOString(),
    };
  }

  private async journeysFor(
    home: HomeRecord,
    userId: string,
    visible: MapMemoryRecord[],
  ): Promise<MapJourneyView[]> {
    const journeys = await this.dependencies.maps.listJourneys(home.id);
    const stops = await this.dependencies.maps.listStops(journeys.map((journey) => journey.id));
    const byId = new Map(visible.map((memory) => [memory.id, memory]));
    const media = await this.dependencies.maps.listMedia(visible.map((memory) => memory.id));
    return Promise.all(
      journeys.map(async (journey) => {
        const ordered = stops
          .filter((stop) => stop.journeyId === journey.id)
          .sort((a, b) => a.displayOrder - b.displayOrder);
        const memories = ordered
          .map((stop) => byId.get(stop.memoryId))
          .filter((memory): memory is MapMemoryRecord => Boolean(memory));
        return {
          id: journey.id,
          title: journey.title,
          description: journey.description,
          mine: journey.createdBy === userId,
          stops: await Promise.all(memories.map((memory) => this.present(memory, userId, media))),
          createdAt: journey.createdAt.toISOString(),
        };
      }),
    );
  }
}

async function broadcastViews(
  views: MemoryMapViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
): Promise<void> {
  const memberViews = await views.viewsForHome(home);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, MEMORY_MAP_UPDATE_EVENT, view);
  }
}

async function notifyPartner(input: {
  home: HomeRecord;
  actorId: string;
  presence?: PresenceReader;
  notifier?: PartnerNotifier;
  memoryId: string;
}): Promise<void> {
  const partnerId = partnerIdOf(input.home, input.actorId);
  if (!partnerId || !input.notifier) {
    return;
  }
  if (input.presence && (await input.presence.isOnline(partnerId))) {
    return;
  }
  await input.notifier.notify(partnerId, {
    title: notificationText('en', 'memoryMap.shared.title'),
    body: notificationText('en', 'memoryMap.shared.body'),
    data: { type: 'memory-map', memoryId: input.memoryId },
  });
}

function assertMediaKey(key: string, homeId: string, purpose: 'snap-photo' | 'capsule-video' | 'voice-note'): void {
  if (!mediaKeyBelongsTo(key, homeId, purpose)) {
    throw new ValidationError('That file does not belong to this home');
  }
}

type MutationDeps = {
  maps: MemoryMapRepository;
  views: MemoryMapViews;
  publisher: RealtimePublisher;
  presence?: PresenceReader;
  notifier?: PartnerNotifier;
  geocoder?: PlaceGeocoder;
};

async function fillPlace(
  geocoder: PlaceGeocoder | undefined,
  latitude: number | null,
  longitude: number | null,
  current: {
    placeName: string | null;
    formattedAddress: string | null;
    city: string | null;
    region: string | null;
    country: string | null;
  },
): Promise<typeof current> {
  if (!geocoder || latitude === null || longitude === null) {
    return current;
  }
  if (current.placeName && current.city && current.country) {
    return current;
  }
  const place = await geocoder.reversePlace(latitude, longitude);
  if (!place) {
    return current;
  }
  return {
    placeName: current.placeName ?? place.placeName,
    formattedAddress: current.formattedAddress ?? place.formattedAddress,
    city: current.city ?? place.city,
    region: current.region ?? place.region,
    country: current.country ?? place.country,
  };
}

export class GetMemoryMap {
  constructor(private readonly dependencies: { views: MemoryMapViews }) {}

  execute(input: {
    userId: string;
    filter?: unknown;
    north?: unknown;
    south?: unknown;
    east?: unknown;
    west?: unknown;
  }): Promise<MemoryMapBoardView> {
    const filter =
      input.filter === 'mine' || input.filter === 'partner' || input.filter === 'ours'
        ? input.filter
        : 'all';
    const bounds = wrapDomain(() =>
      normalizeBounds({
        north: input.north,
        south: input.south,
        east: input.east,
        west: input.west,
      }),
    );
    return this.dependencies.views.boardFor(input.userId, filter, bounds);
  }
}

export class GetMapMemory {
  constructor(private readonly dependencies: { views: MemoryMapViews }) {}

  execute(input: { userId: string; memoryId: string }): Promise<MapMemoryDetailView> {
    return this.dependencies.views.detailFor(input.userId, input.memoryId);
  }
}

export class CreateMapMemory {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date } & MapWriteInput): Promise<MemoryMapBoardView> {
    const { maps, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const drafts = wrapDomain(() => mediaDrafts(input.media));
    for (const draft of drafts) {
      assertMediaKey(
        draft.mediaKey,
        home.id,
        draft.mediaType === 'video' ? 'capsule-video' : 'snap-photo',
      );
    }
    const voiceMediaKey =
      typeof input.voiceMediaKey === 'string' && input.voiceMediaKey.length > 0
        ? input.voiceMediaKey
        : null;
    if (voiceMediaKey) {
      assertMediaKey(voiceMediaKey, home.id, 'voice-note');
    }
    const latitude = wrapDomain(() => normalizeCoordinate(input.latitude, 'latitude'));
    const longitude = wrapDomain(() => normalizeCoordinate(input.longitude, 'longitude'));
    wrapDomain(() => requirePairedCoordinates(latitude, longitude));
    const capturedAt = asDate(input.capturedAt) ?? drafts[0]?.capturedAt ?? null;
    const memoryDate = wrapDomain(() =>
      normalizeMemoryDate(
        input.memoryDate ??
          (capturedAt ? capturedAt.toISOString().slice(0, 10) : now.toISOString().slice(0, 10)),
      ),
    );
    const places = await fillPlace(this.dependencies.geocoder, latitude, longitude, {
      placeName: wrapDomain(() => optionalText(input.placeName, MAP_LIMITS.placeMax, 'place name')),
      formattedAddress: wrapDomain(() =>
        optionalText(input.formattedAddress, MAP_LIMITS.addressMax, 'address'),
      ),
      city: wrapDomain(() => optionalText(input.city, MAP_LIMITS.cityMax, 'city')),
      region: wrapDomain(() => optionalText(input.region, MAP_LIMITS.cityMax, 'region')),
      country: wrapDomain(() => optionalText(input.country, MAP_LIMITS.cityMax, 'country')),
    });
    const record: MapMemoryRecord = {
      id: randomUUID(),
      homeId: home.id,
      createdBy: input.userId,
      title: wrapDomain(() => normalizeTitle(input.title)),
      description: wrapDomain(() =>
        optionalText(input.description, MAP_LIMITS.descriptionMax, 'description'),
      ),
      visibility: wrapDomain(() => normalizeVisibility(input.visibility)),
      memoryDate,
      capturedAt,
      latitude,
      longitude,
      altitude:
        typeof input.altitude === 'number' && Number.isFinite(input.altitude)
          ? input.altitude
          : null,
      ...places,
      locationSource: wrapDomain(() =>
        latitude === null ? null : normalizeLocationSource(input.locationSource) ?? 'manual_selection',
      ),
      collection: wrapDomain(() =>
        optionalText(input.collection, MAP_LIMITS.collectionMax, 'collection'),
      ),
      vaultMemoryId: null,
      voiceMediaKey,
      voiceDurationMs:
        typeof input.voiceDurationMs === 'number' ? Math.round(input.voiceDurationMs) : null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    await maps.insertMemory(record);
    for (const [index, draft] of drafts.entries()) {
      await maps.insertMedia({
        id: randomUUID(),
        memoryId: record.id,
        mediaKey: draft.mediaKey,
        mediaType: draft.mediaType,
        capturedAt: draft.capturedAt,
        latitude: draft.latitude,
        longitude: draft.longitude,
        metadataAvailable: draft.metadataAvailable,
        displayOrder: index,
        uploadedBy: input.userId,
        createdAt: now,
      });
    }
    await broadcastViews(views, home, publisher);
    if (record.visibility !== 'private') {
      await notifyPartner({
        home,
        actorId: input.userId,
        presence: this.dependencies.presence,
        notifier: this.dependencies.notifier,
        memoryId: record.id,
      });
    }
    return views.boardFor(input.userId);
  }
}

export class UpdateMapMemory {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(
    input: { userId: string; memoryId: string; now?: Date } & MapWriteInput,
  ): Promise<MemoryMapBoardView> {
    const { maps, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const memory = await views.requireVisibleMemory(home, input.userId, input.memoryId);
    if (!canEditMapMemory(memory, input.userId)) {
      throw new NotFoundError('Memory not found');
    }
    const now = input.now ?? new Date();
    const latitude =
      input.latitude === undefined
        ? memory.latitude
        : wrapDomain(() => normalizeCoordinate(input.latitude, 'latitude'));
    const longitude =
      input.longitude === undefined
        ? memory.longitude
        : wrapDomain(() => normalizeCoordinate(input.longitude, 'longitude'));
    wrapDomain(() => requirePairedCoordinates(latitude, longitude));
    const places = await fillPlace(this.dependencies.geocoder, latitude, longitude, {
      placeName:
        input.placeName === undefined
          ? memory.placeName
          : wrapDomain(() => optionalText(input.placeName, MAP_LIMITS.placeMax, 'place name')),
      formattedAddress:
        input.formattedAddress === undefined
          ? memory.formattedAddress
          : wrapDomain(() =>
              optionalText(input.formattedAddress, MAP_LIMITS.addressMax, 'address'),
            ),
      city:
        input.city === undefined
          ? memory.city
          : wrapDomain(() => optionalText(input.city, MAP_LIMITS.cityMax, 'city')),
      region:
        input.region === undefined
          ? memory.region
          : wrapDomain(() => optionalText(input.region, MAP_LIMITS.cityMax, 'region')),
      country:
        input.country === undefined
          ? memory.country
          : wrapDomain(() => optionalText(input.country, MAP_LIMITS.cityMax, 'country')),
    });
    if (typeof input.voiceMediaKey === 'string' && input.voiceMediaKey.length > 0) {
      assertMediaKey(input.voiceMediaKey, home.id, 'voice-note');
    }
    await maps.saveMemory({
      ...memory,
      title: input.title === undefined ? memory.title : wrapDomain(() => normalizeTitle(input.title)),
      description:
        input.description === undefined
          ? memory.description
          : wrapDomain(() =>
              optionalText(input.description, MAP_LIMITS.descriptionMax, 'description'),
            ),
      visibility:
        input.visibility === undefined
          ? memory.visibility
          : wrapDomain(() => normalizeVisibility(input.visibility)),
      memoryDate:
        input.memoryDate === undefined
          ? memory.memoryDate
          : wrapDomain(() => normalizeMemoryDate(input.memoryDate)),
      capturedAt: input.capturedAt === undefined ? memory.capturedAt : asDate(input.capturedAt),
      latitude,
      longitude,
      altitude:
        input.altitude === undefined
          ? memory.altitude
          : typeof input.altitude === 'number'
            ? input.altitude
            : null,
      ...places,
      locationSource:
        input.locationSource === undefined
          ? memory.locationSource
          : wrapDomain(() => normalizeLocationSource(input.locationSource)),
      collection:
        input.collection === undefined
          ? memory.collection
          : wrapDomain(() => optionalText(input.collection, MAP_LIMITS.collectionMax, 'collection')),
      voiceMediaKey:
        input.voiceMediaKey === undefined
          ? memory.voiceMediaKey
          : typeof input.voiceMediaKey === 'string' && input.voiceMediaKey.length > 0
            ? input.voiceMediaKey
            : null,
      voiceDurationMs:
        input.voiceDurationMs === undefined
          ? memory.voiceDurationMs
          : typeof input.voiceDurationMs === 'number'
            ? Math.round(input.voiceDurationMs)
            : null,
      updatedAt: now,
    });
    if (input.media !== undefined) {
      const drafts = wrapDomain(() => mediaDrafts(input.media));
      for (const draft of drafts) {
        assertMediaKey(
          draft.mediaKey,
          home.id,
          draft.mediaType === 'video' ? 'capsule-video' : 'snap-photo',
        );
      }
      await maps.deleteMedia(memory.id);
      for (const [index, draft] of drafts.entries()) {
        await maps.insertMedia({
          id: randomUUID(),
          memoryId: memory.id,
          mediaKey: draft.mediaKey,
          mediaType: draft.mediaType,
          capturedAt: draft.capturedAt,
          latitude: draft.latitude,
          longitude: draft.longitude,
          metadataAvailable: draft.metadataAvailable,
          displayOrder: index,
          uploadedBy: input.userId,
          createdAt: now,
        });
      }
    }
    await broadcastViews(views, home, publisher);
    return views.boardFor(input.userId);
  }
}

export class DeleteMapMemory {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    memoryId: string;
    now?: Date;
  }): Promise<MemoryMapBoardView> {
    const { maps, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const memory = await views.requireVisibleMemory(home, input.userId, input.memoryId);
    if (!canEditMapMemory(memory, input.userId)) {
      throw new NotFoundError('Memory not found');
    }
    await maps.saveMemory({
      ...memory,
      deletedAt: input.now ?? new Date(),
      updatedAt: input.now ?? new Date(),
    });
    await broadcastViews(views, home, publisher);
    return views.boardFor(input.userId);
  }
}

export class AddMapMemoryMedia {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(
    input: { userId: string; memoryId: string; now?: Date } & { media?: unknown },
  ): Promise<MapMemoryDetailView> {
    const { maps, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const memory = await views.requireVisibleMemory(home, input.userId, input.memoryId);
    if (!canEditMapMemory(memory, input.userId)) {
      throw new NotFoundError('Memory not found');
    }
    const existing = await maps.listMedia([memory.id]);
    const drafts = wrapDomain(() => mediaDrafts(input.media));
    if (existing.length + drafts.length > MAP_LIMITS.mediaMax) {
      throw new ValidationError(`A memory can hold at most ${MAP_LIMITS.mediaMax} files`);
    }
    const now = input.now ?? new Date();
    for (const [index, draft] of drafts.entries()) {
      assertMediaKey(
        draft.mediaKey,
        home.id,
        draft.mediaType === 'video' ? 'capsule-video' : 'snap-photo',
      );
      await maps.insertMedia({
        id: randomUUID(),
        memoryId: memory.id,
        mediaKey: draft.mediaKey,
        mediaType: draft.mediaType,
        capturedAt: draft.capturedAt,
        latitude: draft.latitude,
        longitude: draft.longitude,
        metadataAvailable: draft.metadataAvailable,
        displayOrder: existing.length + index,
        uploadedBy: input.userId,
        createdAt: now,
      });
    }
    await maps.saveMemory({ ...memory, updatedAt: now });
    await broadcastViews(views, home, publisher);
    return views.detailFor(input.userId, memory.id);
  }
}

export class GetMemoryTimeline {
  constructor(private readonly dependencies: { views: MemoryMapViews; maps: MemoryMapRepository }) {}

  async execute(input: { userId: string; filter?: unknown }): Promise<{
    groups: Array<{ month: string; memories: MapMemoryView[] }>;
  }> {
    const board = await this.dependencies.views.boardFor(
      input.userId,
      input.filter === 'mine' || input.filter === 'partner' || input.filter === 'ours'
        ? input.filter
        : 'all',
    );
    const groups = new Map<string, MapMemoryView[]>();
    for (const memory of board.memories) {
      const month = memory.memoryDate.slice(0, 7);
      const list = groups.get(month) ?? [];
      list.push(memory);
      groups.set(month, list);
    }
    return {
      groups: [...groups.entries()].map(([month, memories]) => ({ month, memories })),
    };
  }
}

export class ReliveMemoryDay {
  constructor(private readonly dependencies: { views: MemoryMapViews }) {}

  async execute(input: { userId: string; date?: unknown; now?: Date }): Promise<ReliveDayView> {
    const now = input.now ?? new Date();
    const date =
      typeof input.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.date)
        ? input.date
        : now.toISOString().slice(0, 10);
    const board = await this.dependencies.views.boardFor(input.userId, 'all');
    const monthDay = date.slice(5);
    const memories = board.memories.filter((memory) => memory.memoryDate.slice(5) === monthDay);
    const years = memories
      .map((memory) => Number(date.slice(0, 4)) - Number(memory.memoryDate.slice(0, 4)))
      .filter((value) => value > 0);
    return {
      date,
      yearsAgo: years.length > 0 ? Math.min(...years) : null,
      memories,
    };
  }
}

export class SearchMapPlaces {
  constructor(private readonly dependencies: { geocoder: PlaceGeocoder }) {}

  execute(input: { query: unknown }): Promise<PlaceDetails[]> {
    const query = wrapDomain(() => optionalText(input.query, MAP_LIMITS.searchMax, 'query'));
    if (!query) {
      return Promise.resolve([]);
    }
    return this.dependencies.geocoder.searchPlaces(query);
  }
}

export class ReverseMapPlace {
  constructor(private readonly dependencies: { geocoder: PlaceGeocoder }) {}

  execute(input: { latitude: unknown; longitude: unknown }): Promise<PlaceDetails | null> {
    const latitude = wrapDomain(() => normalizeCoordinate(input.latitude, 'latitude'));
    const longitude = wrapDomain(() => normalizeCoordinate(input.longitude, 'longitude'));
    wrapDomain(() => requirePairedCoordinates(latitude, longitude));
    if (latitude === null || longitude === null) {
      throw new ValidationError('latitude and longitude are required');
    }
    return this.dependencies.geocoder.reversePlace(latitude, longitude);
  }
}

export class CreateMapJourney {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    title?: unknown;
    description?: unknown;
    memoryIds?: unknown;
    now?: Date;
  }): Promise<MemoryMapBoardView> {
    const { maps, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const memoryIds = journeyMemoryIds(input.memoryIds);
    for (const memoryId of memoryIds) {
      await views.requireVisibleMemory(home, input.userId, memoryId);
    }
    const journey: MapJourneyRecord = {
      id: randomUUID(),
      homeId: home.id,
      createdBy: input.userId,
      title: wrapDomain(() => normalizeTitle(input.title, MAP_LIMITS.journeyTitleMax)),
      description: wrapDomain(() =>
        optionalText(input.description, MAP_LIMITS.descriptionMax, 'description'),
      ),
      createdAt: now,
      updatedAt: now,
    };
    await maps.insertJourney(journey);
    await maps.replaceStops(
      journey.id,
      memoryIds.map((memoryId, index) => ({
        id: randomUUID(),
        journeyId: journey.id,
        memoryId,
        displayOrder: index,
      })),
    );
    await broadcastViews(views, home, publisher);
    return views.boardFor(input.userId);
  }
}

export class UpdateMapJourney {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    journeyId: string;
    title?: unknown;
    description?: unknown;
    memoryIds?: unknown;
    now?: Date;
  }): Promise<MemoryMapBoardView> {
    const { maps, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const journey = await maps.findJourney(input.journeyId);
    if (!journey || journey.homeId !== home.id) {
      throw new NotFoundError('Journey not found');
    }
    if (journey.createdBy !== input.userId) {
      throw new NotFoundError('Journey not found');
    }
    const now = input.now ?? new Date();
    await maps.saveJourney({
      ...journey,
      title:
        input.title === undefined
          ? journey.title
          : wrapDomain(() => normalizeTitle(input.title, MAP_LIMITS.journeyTitleMax)),
      description:
        input.description === undefined
          ? journey.description
          : wrapDomain(() =>
              optionalText(input.description, MAP_LIMITS.descriptionMax, 'description'),
            ),
      updatedAt: now,
    });
    if (input.memoryIds !== undefined) {
      const memoryIds = journeyMemoryIds(input.memoryIds);
      for (const memoryId of memoryIds) {
        await views.requireVisibleMemory(home, input.userId, memoryId);
      }
      await maps.replaceStops(
        journey.id,
        memoryIds.map((memoryId, index) => ({
          id: randomUUID(),
          journeyId: journey.id,
          memoryId,
          displayOrder: index,
        })),
      );
    }
    await broadcastViews(views, home, publisher);
    return views.boardFor(input.userId);
  }
}

export class DeleteMapJourney {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; journeyId: string }): Promise<MemoryMapBoardView> {
    const { maps, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const journey = await maps.findJourney(input.journeyId);
    if (!journey || journey.homeId !== home.id || journey.createdBy !== input.userId) {
      throw new NotFoundError('Journey not found');
    }
    await maps.deleteJourney(journey.id);
    await broadcastViews(views, home, publisher);
    return views.boardFor(input.userId);
  }
}

export class UpdateMapMemoryPrefs {
  constructor(private readonly dependencies: { maps: MemoryMapRepository; views: MemoryMapViews }) {}

  async execute(input: {
    userId: string;
    nearbyReminders: unknown;
    now?: Date;
  }): Promise<{ nearbyReminders: boolean }> {
    await this.dependencies.views.requireHome(input.userId);
    const nearbyReminders = input.nearbyReminders === true;
    await this.dependencies.maps.savePrefs({
      userId: input.userId,
      nearbyReminders,
      updatedAt: input.now ?? new Date(),
    });
    return { nearbyReminders };
  }
}

function journeyMemoryIds(value: unknown): string[] {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new ValidationError('memoryIds must be a list of ids');
  }
  return value.filter((item): item is string => typeof item === 'string');
}
