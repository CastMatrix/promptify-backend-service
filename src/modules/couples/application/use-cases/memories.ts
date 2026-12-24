import { randomUUID } from 'node:crypto';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import { toPaginationMeta, type Paginated } from '@/shared/application/services/pagination';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { DoodleStroke, MemoryKind, MemoryRecord } from '@/modules/couples/domain/types';
import { partnerIdOf } from '@/modules/couples/domain/types';
import { withActiveHome } from '@/modules/couples/application/question-flow';
import {
  presentMemory,
  type MediaUrlResolver,
  type MemoryView,
} from '@/modules/couples/application/views';
import { notificationText } from '@/shared/i18n/notifications';
import type {
  PartnerNotifier,
  PresenceReader,
  RealtimePublisher,
} from '@/modules/vinyl/application/ports';
import { verifyMedia } from '@/modules/vinyl/application/access';
import { newMediaKey } from '@/modules/vinyl/domain/media-key';
import { mediaRule, normalizeContentType } from '@/modules/vinyl/domain/rules';
import type { UploadTicket } from '@/modules/vinyl/application/use-cases/create-upload';

export const MEMORY_CREATED_EVENT = 'memory:created';

const SNAP_UPLOAD_URL_TTL_SECONDS = 15 * 60;

export class ListMemories {
  constructor(
    private readonly dependencies: {
      couples: CoupleRepository;
      resolveMediaUrl?: MediaUrlResolver;
    },
  ) {}

  async execute(input: {
    userId: string;
    kind?: MemoryKind;
    page: number;
    limit: number;
  }): Promise<Paginated<MemoryView>> {
    const home = await this.dependencies.couples.findActiveForUser(input.userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    const page = await this.dependencies.couples.listMemories({
      homeId: home.id,
      ...(input.kind ? { kind: input.kind } : {}),
      page: input.page,
      limit: input.limit,
    });
    const questionIds = page.items.flatMap((memory) =>
      memory.questionId ? [memory.questionId] : [],
    );
    const revealed = new Set(
      await this.dependencies.couples.answeredQuestionIds(input.userId, questionIds),
    );
    return {
      items: await Promise.all(
        page.items.map((memory) =>
          presentMemory(memory, input.userId, revealed, this.dependencies.resolveMediaUrl),
        ),
      ),
      pagination: toPaginationMeta(input.page, input.limit, page.total),
    };
  }
}

export class CreateMemory {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      users: UserRepository;
      publisher: RealtimePublisher;
      presence: PresenceReader;
      notifier: PartnerNotifier;
      storage: ObjectStorage | null;
      resolveMediaUrl?: MediaUrlResolver;
    },
  ) {}

  async execute(
    input: {
      userId: string;
      now?: Date;
    } & (
      | { kind: 'doodle'; strokes: DoodleStroke[]; note?: string }
      | {
          kind: 'snap';
          mediaKey: string;
          note?: string;
          voiceMediaKey?: string;
          voiceDurationMs?: number;
          voiceWaveform?: number[];
        }
    ),
  ): Promise<MemoryView> {
    const now = input.now ?? new Date();
    let partnerId: string | null = null;
    const memory = await withActiveHome(
      this.dependencies.unitOfWork,
      this.dependencies.couples,
      input.userId,
      async (home, ctx) => {
        const note = input.note && input.note.length > 0 ? input.note : null;
        if (input.kind === 'snap') {
          const storage = this.dependencies.storage;
          if (!storage) {
            throw new ValidationError('Photo uploads are unavailable right now');
          }
          await verifyMedia({
            storage,
            key: input.mediaKey,
            homeId: home.id,
            purpose: 'snap-photo',
          });
          if (input.voiceMediaKey) {
            await verifyMedia({
              storage,
              key: input.voiceMediaKey,
              homeId: home.id,
              purpose: 'voice-note',
            });
          }
        }
        const draft = this.build(input, home.id, note, now);
        const otherId = partnerIdOf(home, input.userId);
        if (home.status === 'linked' && otherId) {
          partnerId = otherId;
          const partner = await this.dependencies.users.findById(otherId);
          const label = input.kind === 'snap' ? 'Snap' : 'Doodle';
          draft.title = partner ? `${label} for ${partner.displayName}` : label;
        }
        await this.dependencies.couples.insertMemory(draft, ctx);
        return draft;
      },
    );
    if (partnerId) {
      await this.notifyPartner(memory, input.userId, partnerId);
    }
    return presentMemory(
      memory,
      input.userId,
      new Set(),
      this.dependencies.resolveMediaUrl,
    );
  }

  private async notifyPartner(
    memory: MemoryRecord,
    userId: string,
    partnerId: string,
  ): Promise<void> {
    if (await this.dependencies.presence.isOnline(partnerId)) {
      this.dependencies.publisher.toUser(partnerId, MEMORY_CREATED_EVENT, {
        memoryId: memory.id,
        kind: memory.kind,
        fromUserId: userId,
      });
      return;
    }
    const sender = await this.dependencies.users.findById(userId);
    const partner = await this.dependencies.users.findById(partnerId);
    const locale = partner?.locale;
    const senderName = sender?.displayName ?? notificationText(locale, 'fallback.partnerName');
    const isSnap = memory.kind === 'snap';
    await this.dependencies.notifier.notify(partnerId, {
      title: notificationText(locale, isSnap ? 'snap.received.title' : 'doodle.received.title', {
        name: senderName,
      }),
      body: notificationText(locale, isSnap ? 'snap.received.body' : 'doodle.received.body'),
      data: { route: 'Today' },
    });
  }

  private build(
    input: { userId: string } & (
      | { kind: 'doodle'; strokes: DoodleStroke[] }
      | {
          kind: 'snap';
          mediaKey: string;
          voiceMediaKey?: string;
          voiceDurationMs?: number;
          voiceWaveform?: number[];
        }
    ),
    homeId: string,
    note: string | null,
    now: Date,
  ): MemoryRecord {
    const base = {
      id: randomUUID(),
      homeId,
      authorId: input.userId,
      note,
      voiceMediaKey: null,
      voiceDurationMs: null,
      voiceWaveform: null,
      questionId: null,
      reactionEmoji: null,
      createdAt: now,
      updatedAt: now,
    };
    if (input.kind === 'doodle') {
      return {
        ...base,
        kind: 'doodle',
        title: 'Doodle',
        strokes: input.strokes.map((stroke) => ({
          ...stroke,
          color: stroke.color.toUpperCase(),
        })),
        snapId: null,
        mediaKey: null,
      };
    }
    return {
      ...base,
      kind: 'snap',
      title: 'Snap',
      strokes: null,
      snapId: null,
      mediaKey: input.mediaKey,
      voiceMediaKey: input.voiceMediaKey ?? null,
      voiceDurationMs: input.voiceDurationMs ?? null,
      voiceWaveform: input.voiceWaveform ?? null,
    };
  }
}

/** Issues a signed PUT URL for a snap photo, scoped to the caller's home like vinyl uploads. */
export class CreateSnapUpload {
  constructor(
    private readonly dependencies: { couples: CoupleRepository; storage: ObjectStorage | null },
  ) {}

  async execute(input: {
    userId: string;
    contentType: string;
    sizeBytes: number;
    purpose?: 'snap-photo' | 'chat-photo' | 'voice-note' | 'capsule-video';
  }): Promise<UploadTicket> {
    const storage = this.dependencies.storage;
    if (!storage) {
      throw new ValidationError('Photo uploads are unavailable right now');
    }
    const home = await this.dependencies.couples.findActiveForUser(input.userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    const purpose = input.purpose ?? 'snap-photo';
    const rule = mediaRule(purpose);
    const contentType = normalizeContentType(input.contentType);
    if (!rule.contentTypes.includes(contentType)) {
      throw new ValidationError('That file type is not supported', [
        { path: 'body.contentType', message: `Use one of ${rule.contentTypes.join(', ')}` },
      ]);
    }
    if (input.sizeBytes > rule.maxBytes) {
      throw new ValidationError('That file is too large', [
        { path: 'body.sizeBytes', message: `Files can be up to ${rule.maxBytes} bytes` },
      ]);
    }
    const key = newMediaKey(home.id, purpose, contentType);
    const upload = await storage.createUploadUrl({
      key,
      contentType,
      sizeBytes: input.sizeBytes,
      expiresInSeconds: SNAP_UPLOAD_URL_TTL_SECONDS,
    });
    return {
      key,
      uploadUrl: upload.url,
      method: upload.method,
      headers: upload.headers,
      expiresAt: upload.expiresAt.toISOString(),
    };
  }
}

export class ReactToMemory {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      couples: CoupleRepository;
      resolveMediaUrl?: MediaUrlResolver;
    },
  ) {}

  async execute(input: {
    userId: string;
    memoryId: string;
    emoji: string;
    now?: Date;
  }): Promise<MemoryView> {
    const now = input.now ?? new Date();
    const memory = await withActiveHome(
      this.dependencies.unitOfWork,
      this.dependencies.couples,
      input.userId,
      async (home, ctx) => {
        const current = await this.dependencies.couples.findMemory(home.id, input.memoryId, ctx);
        if (!current) {
          throw new NotFoundError('Memory not found');
        }
        if (current.authorId === input.userId) {
          throw new ConflictError('You cannot react to your own memory');
        }
        const next: MemoryRecord = { ...current, reactionEmoji: input.emoji, updatedAt: now };
        await this.dependencies.couples.saveMemory(next, ctx);
        return next;
      },
    );
    const revealed =
      memory.questionId === null
        ? new Set<string>()
        : new Set(
            await this.dependencies.couples.answeredQuestionIds(input.userId, [memory.questionId]),
          );
    return presentMemory(memory, input.userId, revealed, this.dependencies.resolveMediaUrl);
  }
}
