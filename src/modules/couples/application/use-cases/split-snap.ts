import { randomUUID } from 'node:crypto';

import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  SplitSnapMemoryRepository,
  SplitSnapSessionRepository,
} from '@/modules/couples/domain/repositories/split-snap-repository';
import {
  bothSplitSnapSubmitted,
  emptySplitSnapSession,
  isAnniversaryChallenge,
  isSplitSnapSelectableThemeId,
  isSplitSnapThemeId,
  normalizeSplitSnapCamera,
  normalizeSplitSnapKey,
  resolveSplitSnapStartTheme,
  splitSnapChallengeDate,
  splitSnapPhotoKey,
  splitSnapThemeForDate,
  type SplitSnapCamera,
  type SplitSnapMemoryRecord,
  type SplitSnapPhase,
  type SplitSnapSelectableThemeId,
  type SplitSnapSessionRecord,
} from '@/modules/couples/domain/split-snap';
import type { HomeRecord } from '@/modules/couples/domain/types';
import { mediaKeyBelongsTo } from '@/modules/vinyl/domain/media-key';
import type { PartnerNotifier, RealtimePublisher } from '@/modules/vinyl/application/ports';
import { notificationText } from '@/shared/i18n/notifications';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '@/shared/errors/app-error';

export const SPLIT_SNAP_UPDATE_EVENT = 'partner:split-snap:update';

/**
 * Viewer-relative split-snap round. Your own photo appears as soon as you
 * post. The partner photo stays hidden until both have posted, so the
 * reveal is the moment both halves become one photograph.
 */
export interface SplitSnapView {
  phase: SplitSnapPhase;
  hasPartner: boolean;
  themeId: SplitSnapSelectableThemeId;
  themeLabel: string | null;
  challengeDate: string;
  youSubmitted: boolean;
  partnerSubmitted: boolean;
  yourPhotoUrl: string | null;
  yourCamera: SplitSnapCamera | null;
  partnerPhotoUrl: string | null;
  partnerCamera: SplitSnapCamera | null;
  startedByMe: boolean;
  roundsPlayed: number;
  latestMemoryId: string | null;
  latestFavorited: boolean;
  vaultCount: number;
}

export interface SplitSnapMemoryView {
  id: string;
  themeId: SplitSnapSelectableThemeId;
  themeLabel: string | null;
  challengeDate: string;
  revealedAt: string;
  yourPhotoUrl: string | null;
  yourCamera: SplitSnapCamera;
  partnerPhotoUrl: string | null;
  partnerCamera: SplitSnapCamera;
  favorited: boolean;
  anniversary: boolean;
}

export interface SplitSnapTimelineView {
  items: SplitSnapMemoryView[];
}

type ResolveMediaUrl = (key: string) => Promise<string | null>;

function themeOf(session: SplitSnapSessionRecord, now: Date): {
  themeId: SplitSnapSelectableThemeId;
  themeLabel: string | null;
  challengeDate: string;
} {
  const challengeDate = session.challengeDate ?? splitSnapChallengeDate(now);
  if (session.themeId === 'custom' && session.themeLabel) {
    return { themeId: 'custom', themeLabel: session.themeLabel, challengeDate };
  }
  const themeId =
    session.themeId && isSplitSnapSelectableThemeId(session.themeId) && session.themeId !== 'custom'
      ? session.themeId
      : splitSnapThemeForDate(challengeDate);
  return { themeId, themeLabel: null, challengeDate };
}

async function signed(
  resolveMediaUrl: ResolveMediaUrl,
  key: string | null,
): Promise<string | null> {
  if (!key) {
    return null;
  }
  return resolveMediaUrl(key);
}

function idleView(home: HomeRecord, now: Date, vaultCount: number): SplitSnapView {
  const challengeDate = splitSnapChallengeDate(now);
  return {
    phase: 'idle',
    hasPartner: Boolean(home.invitedId),
    themeId: splitSnapThemeForDate(challengeDate),
    themeLabel: null,
    challengeDate,
    youSubmitted: false,
    partnerSubmitted: false,
    yourPhotoUrl: null,
    yourCamera: null,
    partnerPhotoUrl: null,
    partnerCamera: null,
    startedByMe: false,
    roundsPlayed: 0,
    latestMemoryId: null,
    latestFavorited: false,
    vaultCount,
  };
}

/** Builds the viewer-relative split-snap views for a home. */
export class SplitSnapViews {
  constructor(
    private readonly dependencies: {
      sessions: SplitSnapSessionRepository;
      memories: SplitSnapMemoryRepository;
      couples: CoupleRepository;
      resolveMediaUrl: ResolveMediaUrl;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string, now: Date = new Date()): Promise<SplitSnapView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, now);
    return views.get(userId) ?? idleView(home, now, 0);
  }

  async viewsForHome(
    home: HomeRecord,
    now: Date = new Date(),
  ): Promise<Map<string, SplitSnapView>> {
    const { sessions, memories, resolveMediaUrl } = this.dependencies;
    const stored =
      (await sessions.findSessionByHomeId(home.id)) ?? emptySplitSnapSession(home.id, now);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const revealed = stored.phase === 'revealed';
    const challenge = themeOf(stored.phase === 'idle' ? emptySplitSnapSession(home.id, now) : stored, now);
    const history = await memories.listByHomeId(home.id);
    const latest = history[0] ?? null;
    const entries: Array<readonly [string, SplitSnapView]> = [];
    for (const memberId of members) {
      const isCreator = memberId === home.creatorId;
      const yourKey = splitSnapPhotoKey(
        isCreator ? stored.aMediaKey : stored.bMediaKey,
        isCreator ? stored.aFrontKey : stored.bFrontKey,
      );
      const yourCamera = isCreator ? stored.aCamera : stored.bCamera;
      const yourAt = isCreator ? stored.aSubmittedAt : stored.bSubmittedAt;
      const partnerKey = splitSnapPhotoKey(
        isCreator ? stored.bMediaKey : stored.aMediaKey,
        isCreator ? stored.bFrontKey : stored.aFrontKey,
      );
      const partnerCamera = isCreator ? stored.bCamera : stored.aCamera;
      const partnerAt = isCreator ? stored.bSubmittedAt : stored.aSubmittedAt;
      const youSubmitted = yourAt !== null;
      const partnerSubmitted = partnerAt !== null;
      const vaulted = await memories.vaultedIds(memberId, home.id);
      const view: SplitSnapView = {
        phase: stored.phase,
        hasPartner: Boolean(home.invitedId),
        themeId: challenge.themeId,
        themeLabel: challenge.themeLabel,
        challengeDate: challenge.challengeDate,
        youSubmitted,
        partnerSubmitted,
        yourPhotoUrl: youSubmitted ? await signed(resolveMediaUrl, yourKey) : null,
        yourCamera: youSubmitted ? yourCamera : null,
        partnerPhotoUrl:
          revealed && partnerSubmitted ? await signed(resolveMediaUrl, partnerKey) : null,
        partnerCamera: revealed && partnerSubmitted ? partnerCamera : null,
        startedByMe: stored.startedByUserId === memberId,
        roundsPlayed: stored.roundsPlayed,
        latestMemoryId: revealed ? latest?.id ?? null : null,
        latestFavorited: revealed && latest ? vaulted.has(latest.id) : false,
        vaultCount: vaulted.size,
      };
      entries.push([memberId, view] as const);
    }
    return new Map(entries);
  }

  async memoryViewFor(
    userId: string,
    memory: SplitSnapMemoryRecord,
    home: HomeRecord,
    favorited: boolean,
  ): Promise<SplitSnapMemoryView> {
    const isCreator = userId === home.creatorId;
    const yourKey = isCreator ? memory.aMediaKey : memory.bMediaKey;
    const partnerKey = isCreator ? memory.bMediaKey : memory.aMediaKey;
    if (memory.themeId === 'custom' && memory.themeLabel) {
      return {
        id: memory.id,
        themeId: 'custom',
        themeLabel: memory.themeLabel,
        challengeDate: memory.challengeDate,
        revealedAt: memory.revealedAt.toISOString(),
        yourPhotoUrl: await signed(this.dependencies.resolveMediaUrl, yourKey),
        yourCamera: isCreator ? memory.aCamera : memory.bCamera,
        partnerPhotoUrl: await signed(this.dependencies.resolveMediaUrl, partnerKey),
        partnerCamera: isCreator ? memory.bCamera : memory.aCamera,
        favorited,
        anniversary: isAnniversaryChallenge(memory.challengeDate, home.linkedAt),
      };
    }
    const themeId = isSplitSnapThemeId(memory.themeId)
      ? memory.themeId
      : splitSnapThemeForDate(memory.challengeDate);
    return {
      id: memory.id,
      themeId,
      themeLabel: null,
      challengeDate: memory.challengeDate,
      revealedAt: memory.revealedAt.toISOString(),
      yourPhotoUrl: await signed(this.dependencies.resolveMediaUrl, yourKey),
      yourCamera: isCreator ? memory.aCamera : memory.bCamera,
      partnerPhotoUrl: await signed(this.dependencies.resolveMediaUrl, partnerKey),
      partnerCamera: isCreator ? memory.bCamera : memory.aCamera,
      favorited,
      anniversary: isAnniversaryChallenge(memory.challengeDate, home.linkedAt),
    };
  }
}

async function broadcastViews(
  views: SplitSnapViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
  now: Date,
): Promise<void> {
  const memberViews = await views.viewsForHome(home, now);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, SPLIT_SNAP_UPDATE_EVENT, view);
  }
}

async function loadSession(
  sessions: SplitSnapSessionRepository,
  homeId: string,
  now: Date,
): Promise<SplitSnapSessionRecord> {
  return (
    (await sessions.findSessionByHomeId(homeId)) ?? emptySplitSnapSession(homeId, now)
  );
}

function openRound(
  session: SplitSnapSessionRecord,
  userId: string,
  now: Date,
  pick?: { themeId: SplitSnapSelectableThemeId; themeLabel: string | null },
): SplitSnapSessionRecord {
  const challengeDate = splitSnapChallengeDate(now);
  const theme = pick ?? {
    themeId: splitSnapThemeForDate(challengeDate),
    themeLabel: null,
  };
  return {
    ...session,
    phase: 'open',
    windowStartedAt: now,
    windowEndsAt: null,
    startedByUserId: userId,
    themeId: theme.themeId,
    themeLabel: theme.themeLabel,
    challengeDate,
    aMediaKey: null,
    aCamera: null,
    aFrontKey: null,
    aBackKey: null,
    aSubmittedAt: null,
    bMediaKey: null,
    bCamera: null,
    bFrontKey: null,
    bBackKey: null,
    bSubmittedAt: null,
    updatedAt: now,
  };
}

interface MutationDeps {
  sessions: SplitSnapSessionRepository;
  memories: SplitSnapMemoryRepository;
  views: SplitSnapViews;
  publisher: RealtimePublisher;
  notifier?: PartnerNotifier;
}

async function notifyBoth(
  home: HomeRecord,
  memoryId: string,
  notifier: PartnerNotifier | undefined,
): Promise<void> {
  if (!notifier || !home.invitedId) {
    return;
  }
  const message = {
    title: notificationText('en', 'splitSnap.ready.title'),
    body: notificationText('en', 'splitSnap.ready.body'),
    data: { type: 'split-snap', memoryId },
  };
  await notifier.notify(home.creatorId, message);
  await notifier.notify(home.invitedId, message);
}

async function revealIfReady(
  deps: MutationDeps,
  home: HomeRecord,
  session: SplitSnapSessionRecord,
  now: Date,
): Promise<SplitSnapSessionRecord> {
  if (!bothSplitSnapSubmitted(session)) {
    return session;
  }
  const yourKey = splitSnapPhotoKey(session.aMediaKey, session.aFrontKey);
  const partnerKey = splitSnapPhotoKey(session.bMediaKey, session.bFrontKey);
  if (!yourKey || !partnerKey) {
    return session;
  }
  const challenge = themeOf(session, now);
  const memory: SplitSnapMemoryRecord = {
    id: randomUUID(),
    homeId: home.id,
    themeId: challenge.themeId,
    themeLabel: challenge.themeLabel,
    challengeDate: challenge.challengeDate,
    aMediaKey: yourKey,
    aCamera: session.aCamera ?? 'back',
    bMediaKey: partnerKey,
    bCamera: session.bCamera ?? 'back',
    revealedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  await deps.memories.create(memory);
  const revealed: SplitSnapSessionRecord = {
    ...session,
    phase: 'revealed',
    roundsPlayed: session.roundsPlayed + 1,
    updatedAt: now,
  };
  await deps.sessions.upsertSession(revealed);
  await notifyBoth(home, memory.id, deps.notifier);
  return revealed;
}

/** Opens today's challenge. Starting again while it is open returns the same round. */
export class StartSplitSnap {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    themeId?: unknown;
    customTheme?: unknown;
    now?: Date;
  }): Promise<SplitSnapView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing split-snap');
    }
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'open') {
      const challengeDate = splitSnapChallengeDate(now);
      const pick = resolveSplitSnapStartTheme({
        themeId: input.themeId,
        customTheme: input.customTheme,
        challengeDate,
      });
      await sessions.upsertSession(openRound(session, input.userId, now, pick));
      await broadcastViews(views, home, publisher, now);
    }
    return views.viewFor(input.userId, now);
  }
}

/**
 * Locks in the caller's single photo. The first photo opens today's
 * challenge if nobody has started it. When both partners have posted,
 * the split photograph is saved and both are notified.
 */
export class SubmitSplitSnap {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    mediaKey: unknown;
    camera: unknown;
    now?: Date;
  }): Promise<SplitSnapView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before playing split-snap');
    }
    const now = input.now ?? new Date();
    let session = await loadSession(sessions, home.id, now);
    if (session.phase !== 'open') {
      session = openRound(session, input.userId, now);
    }
    const isCreator = input.userId === home.creatorId;
    if ((isCreator ? session.aSubmittedAt : session.bSubmittedAt) !== null) {
      throw new ConflictError('You already posted this split-snap');
    }
    const mediaKey = normalizeSplitSnapKey(input.mediaKey, 'mediaKey');
    const camera = normalizeSplitSnapCamera(input.camera);
    if (!mediaKeyBelongsTo(mediaKey, home.id, 'snap-photo')) {
      throw new ValidationError('Photos must be uploaded for this home');
    }
    const updated: SplitSnapSessionRecord = {
      ...session,
      aMediaKey: isCreator ? mediaKey : session.aMediaKey,
      aCamera: isCreator ? camera : session.aCamera,
      aFrontKey: isCreator ? mediaKey : session.aFrontKey,
      aSubmittedAt: isCreator ? now : session.aSubmittedAt,
      bMediaKey: isCreator ? session.bMediaKey : mediaKey,
      bCamera: isCreator ? session.bCamera : camera,
      bFrontKey: isCreator ? session.bFrontKey : mediaKey,
      bSubmittedAt: isCreator ? session.bSubmittedAt : now,
      updatedAt: now,
    };
    await sessions.upsertSession(updated);
    await revealIfReady(this.dependencies, home, updated, now);
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Abandons the live round back to idle. Saved memories stay. */
export class ResetSplitSnap {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<SplitSnapView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    await sessions.upsertSession({
      ...emptySplitSnapSession(home.id, session.createdAt),
      roundsPlayed: session.roundsPlayed,
      createdAt: session.createdAt,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class GetSplitSnap {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<SplitSnapView> {
    const now = input.now ?? new Date();
    return this.dependencies.views.viewFor(input.userId, now);
  }
}

export class GetSplitSnapTimeline {
  constructor(
    private readonly dependencies: {
      memories: SplitSnapMemoryRepository;
      views: SplitSnapViews;
    },
  ) {}

  async execute(input: {
    userId: string;
    vaultOnly?: boolean;
  }): Promise<SplitSnapTimelineView> {
    const home = await this.dependencies.views.requireHome(input.userId);
    const memories = await this.dependencies.memories.listByHomeId(home.id);
    const vaulted = await this.dependencies.memories.vaultedIds(input.userId, home.id);
    const items: SplitSnapMemoryView[] = [];
    for (const memory of memories) {
      if (input.vaultOnly && !vaulted.has(memory.id)) {
        continue;
      }
      items.push(
        await this.dependencies.views.memoryViewFor(
          input.userId,
          memory,
          home,
          vaulted.has(memory.id),
        ),
      );
    }
    return { items };
  }
}

export class SetSplitSnapVault {
  constructor(
    private readonly dependencies: {
      memories: SplitSnapMemoryRepository;
      views: SplitSnapViews;
    },
  ) {}

  async execute(input: {
    userId: string;
    memoryId: string;
    saved: boolean;
    now?: Date;
  }): Promise<SplitSnapMemoryView> {
    const home = await this.dependencies.views.requireHome(input.userId);
    const memory = await this.dependencies.memories.findById(input.memoryId);
    if (!memory || memory.homeId !== home.id) {
      throw new NotFoundError('Split-snap memory not found');
    }
    const now = input.now ?? new Date();
    await this.dependencies.memories.setVaulted(
      input.userId,
      memory.id,
      input.saved,
      now,
    );
    return this.dependencies.views.memoryViewFor(
      input.userId,
      memory,
      home,
      input.saved,
    );
  }
}
