import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { CoDrawSessionRepository } from '@/modules/couples/domain/repositories/codraw-repository';
import {
  CODRAW_RULES,
  emptyCoDrawSession,
  normalizeCoDrawStroke,
  type CoDrawSessionRecord,
  type CoDrawStroke,
} from '@/modules/couples/domain/codraw';
import { partnerIdOf, type HomeRecord } from '@/modules/couples/domain/types';
import { DomainException } from '@/shared/domain/domain-exception';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const CODRAW_UPDATE_EVENT = 'partner:codraw:update';
export const CODRAW_PRESENCE_EVENT = 'codraw:presence';
export const CODRAW_LIVE_EVENT = 'codraw:live';
export const CODRAW_LIVE_END_EVENT = 'codraw:live-end';

export interface CoDrawStrokeView {
  id: string;
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
  mine: boolean;
}

/** Viewer-relative shared canvas. */
export interface CoDrawView {
  hasPartner: boolean;
  partnerPresent: boolean;
  revision: number;
  strokes: CoDrawStrokeView[];
}

export interface CoDrawLivePayload {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
  fromUserId: string;
}

export interface CoDrawPresencePayload {
  userId: string;
  present: boolean;
}

/** In-memory board presence. A killed app is cleared on socket disconnect. */
export class CoDrawPresence {
  private readonly present = new Set<string>();

  set(userId: string, present: boolean): void {
    if (present) {
      this.present.add(userId);
    } else {
      this.present.delete(userId);
    }
  }

  isPresent(userId: string): boolean {
    return this.present.has(userId);
  }
}

function toStrokeView(stroke: CoDrawStroke, userId: string): CoDrawStrokeView {
  return {
    id: stroke.id,
    color: stroke.color,
    width: stroke.width,
    points: stroke.points,
    mine: stroke.authorId === userId,
  };
}

function idleView(hasPartner: boolean): CoDrawView {
  return {
    hasPartner,
    partnerPresent: false,
    revision: 0,
    strokes: [],
  };
}

function asValidation(error: unknown): never {
  if (error instanceof DomainException) {
    throw new ValidationError(error.message);
  }
  throw error;
}

export class CoDrawViews {
  constructor(
    private readonly dependencies: {
      sessions: CoDrawSessionRepository;
      couples: CoupleRepository;
      presence: CoDrawPresence;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string, now: Date = new Date()): Promise<CoDrawView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home, now);
    return views.get(userId) ?? idleView(Boolean(home.invitedId));
  }

  async viewsForHome(
    home: HomeRecord,
    now: Date = new Date(),
  ): Promise<Map<string, CoDrawView>> {
    const stored =
      (await this.dependencies.sessions.findSessionByHomeId(home.id)) ??
      emptyCoDrawSession(home.id, now);
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const entries = members.map((memberId): readonly [string, CoDrawView] => {
      const partnerId = partnerIdOf(home, memberId);
      const view: CoDrawView = {
        hasPartner: Boolean(home.invitedId),
        partnerPresent: partnerId ? this.dependencies.presence.isPresent(partnerId) : false,
        revision: stored.revision,
        strokes: stored.strokes.map(stroke => toStrokeView(stroke, memberId)),
      };
      return [memberId, view] as const;
    });
    return new Map(entries);
  }
}

async function broadcastViews(
  views: CoDrawViews,
  home: HomeRecord,
  publisher: RealtimePublisher,
  now: Date,
): Promise<void> {
  const memberViews = await views.viewsForHome(home, now);
  for (const [memberId, view] of memberViews) {
    publisher.toUser(memberId, CODRAW_UPDATE_EVENT, view);
  }
}

async function loadSession(
  sessions: CoDrawSessionRepository,
  homeId: string,
  now: Date,
): Promise<CoDrawSessionRecord> {
  return (await sessions.findSessionByHomeId(homeId)) ?? emptyCoDrawSession(homeId, now);
}

interface MutationDeps {
  sessions: CoDrawSessionRepository;
  views: CoDrawViews;
  publisher: RealtimePublisher;
}

export class GetCoDraw {
  constructor(private readonly dependencies: { views: CoDrawViews }) {}

  async execute(input: { userId: string }): Promise<CoDrawView> {
    return this.dependencies.views.viewFor(input.userId);
  }
}

export class AddCoDrawStroke {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: {
    userId: string;
    stroke: unknown;
    now?: Date;
  }): Promise<CoDrawView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    if (!home.invitedId) {
      throw new ConflictError('Link with your partner before co-drawing');
    }
    const now = input.now ?? new Date();
    let stroke: CoDrawStroke;
    try {
      stroke = normalizeCoDrawStroke(input.stroke, input.userId);
    } catch (error) {
      asValidation(error);
    }
    const session = await loadSession(sessions, home.id, now);
    if (session.strokes.some(existing => existing.id === stroke.id)) {
      return views.viewFor(input.userId, now);
    }
    if (session.strokes.length >= CODRAW_RULES.maxStrokes) {
      throw new ConflictError('The shared canvas is full');
    }
    await sessions.upsertSession({
      ...session,
      strokes: [...session.strokes, stroke],
      revision: session.revision + 1,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

/** Removes the caller's most recent stroke. Partner strokes stay. */
export class UndoCoDrawStroke {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<CoDrawView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    let index = -1;
    for (let i = session.strokes.length - 1; i >= 0; i -= 1) {
      if (session.strokes[i]?.authorId === input.userId) {
        index = i;
        break;
      }
    }
    if (index < 0) {
      return views.viewFor(input.userId, now);
    }
    const strokes = session.strokes.filter((_, i) => i !== index);
    await sessions.upsertSession({
      ...session,
      strokes,
      revision: session.revision + 1,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

export class ClearCoDraw {
  constructor(private readonly dependencies: MutationDeps) {}

  async execute(input: { userId: string; now?: Date }): Promise<CoDrawView> {
    const { sessions, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const now = input.now ?? new Date();
    const session = await loadSession(sessions, home.id, now);
    await sessions.upsertSession({
      ...session,
      strokes: [],
      revision: session.revision + 1,
      updatedAt: now,
    });
    await broadcastViews(views, home, publisher, now);
    return views.viewFor(input.userId, now);
  }
}

async function requirePartner(
  couples: CoupleRepository,
  userId: string,
): Promise<{ home: HomeRecord; partnerId: string }> {
  const home = await couples.findActiveForUser(userId);
  if (!home) {
    throw new NotFoundError('Home not found');
  }
  const partnerId = partnerIdOf(home, userId);
  if (!partnerId) {
    throw new ConflictError('Link with your partner before co-drawing');
  }
  return { home, partnerId };
}

export class SetCoDrawPresence {
  constructor(
    private readonly dependencies: {
      couples: CoupleRepository;
      presence: CoDrawPresence;
      publisher: RealtimePublisher;
      views: CoDrawViews;
    },
  ) {}

  async execute(input: { userId: string; present: boolean }): Promise<{ delivered: boolean }> {
    const { partnerId } = await requirePartner(this.dependencies.couples, input.userId);
    this.dependencies.presence.set(input.userId, input.present);
    this.dependencies.publisher.toUser(partnerId, CODRAW_PRESENCE_EVENT, {
      userId: input.userId,
      present: input.present,
    } satisfies CoDrawPresencePayload);
    const view = await this.dependencies.views.viewFor(partnerId);
    this.dependencies.publisher.toUser(partnerId, CODRAW_UPDATE_EVENT, view);
    return { delivered: true };
  }
}

export class RelayCoDrawLive {
  constructor(
    private readonly dependencies: {
      couples: CoupleRepository;
      publisher: RealtimePublisher;
    },
  ) {}

  async execute(input: {
    userId: string;
    stroke: unknown;
  }): Promise<{ delivered: boolean }> {
    const { partnerId } = await requirePartner(this.dependencies.couples, input.userId);
    let stroke: CoDrawStroke;
    try {
      stroke = normalizeCoDrawStroke(
        input.stroke,
        input.userId,
        CODRAW_RULES.liveMaxPoints,
      );
    } catch (error) {
      asValidation(error);
    }
    this.dependencies.publisher.toUser(partnerId, CODRAW_LIVE_EVENT, {
      color: stroke.color,
      width: stroke.width,
      points: stroke.points,
      fromUserId: input.userId,
    } satisfies CoDrawLivePayload);
    return { delivered: true };
  }
}

export class EndCoDrawLive {
  constructor(
    private readonly dependencies: {
      couples: CoupleRepository;
      publisher: RealtimePublisher;
    },
  ) {}

  async execute(input: { userId: string }): Promise<{ delivered: boolean }> {
    const { partnerId } = await requirePartner(this.dependencies.couples, input.userId);
    this.dependencies.publisher.toUser(partnerId, CODRAW_LIVE_END_EVENT, {
      fromUserId: input.userId,
    });
    return { delivered: true };
  }
}
