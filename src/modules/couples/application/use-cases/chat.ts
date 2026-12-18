import { randomUUID } from 'node:crypto';
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '@/shared/errors/app-error';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import {
  CHAT_RULES,
  normalizeChatBody,
  normalizeChatMedia,
  truncatePreview,
  type ChatMediaType,
  type ChatMessageRecord,
  type ConversationRecord,
} from '@/modules/couples/domain/chat';
import { mediaKeyBelongsTo } from '@/modules/vinyl/domain/media-key';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { ChatRepository } from '@/modules/couples/domain/repositories/chat-repository';
import { partnerIdOf, type HomeRecord } from '@/modules/couples/domain/types';
import { notificationText } from '@/shared/i18n/notifications';
import type {
  PartnerNotifier,
  PresenceReader,
  RealtimePublisher,
} from '@/modules/vinyl/application/ports';

export const CHAT_SEND_EVENT = 'chat:send';
export const CHAT_RECEIVED_EVENT = 'chat:received';
export const CHAT_MARK_READ_EVENT = 'chat:mark-read';
export const CHAT_READ_EVENT = 'chat:read';
export const CHAT_EDIT_EVENT = 'chat:edit';
export const CHAT_EDITED_EVENT = 'chat:edited';
export const CHAT_DELETE_EVENT = 'chat:delete';
export const CHAT_DELETED_EVENT = 'chat:deleted';
export const CHAT_TYPING_EVENT = 'chat:typing';

interface UserNameReader {
  findById(userId: string): Promise<{ displayName: string; locale?: string } | null>;
}

interface ChatDeps {
  unitOfWork: UnitOfWork;
  couples: CoupleRepository;
  chats: ChatRepository;
  users: UserNameReader;
  publisher: RealtimePublisher;
  presence: PresenceReader;
  notifier: PartnerNotifier;
  resolveMediaUrl?: (key: string) => Promise<string | null>;
}

export interface ChatMessageView {
  id: string;
  conversationId: string;
  senderId: string;
  clientId: string | null;
  body: string;
  mediaUrl: string | null;
  mediaType: ChatMediaType | null;
  voiceDurationMs: number | null;
  delivered: boolean;
  read: boolean;
  edited: boolean;
  deleted: boolean;
  createdAt: string;
}

export interface SendChatMessageResult {
  message: ChatMessageView;
  delivered: boolean;
  duplicate: boolean;
}

export interface ChatHistoryResult {
  messages: ChatMessageView[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface ChatSummary {
  conversationId: string | null;
  lastMessage: ChatMessageView | null;
  unreadCount: number;
  partnerId: string;
  partnerName: string | null;
  partnerOnline: boolean;
}

export interface MarkChatReadResult {
  unreadCount: number;
  marked: number;
}

/**
 * The chat exists only inside a linked home, and the partner is always
 * derived from that home — a client can never address a message to
 * anyone but the other member of its own home.
 */
async function requireLinkedHome(
  couples: CoupleRepository,
  userId: string,
): Promise<{ home: HomeRecord; partnerId: string }> {
  const home = await couples.findActiveForUser(userId);
  if (!home) {
    throw new NotFoundError('Home not found');
  }
  const partnerId = partnerIdOf(home, userId);
  if (!partnerId || home.status !== 'linked') {
    throw new ConflictError('Link with your partner before chatting');
  }
  return { home, partnerId };
}

function validBody(value: unknown): string {
  const text = normalizeChatBody(value);
  if (!text) {
    throw new ValidationError('Request validation failed', [
      {
        path: 'body.body',
        message: `Message must be between 1 and ${CHAT_RULES.maxBodyLength} characters`,
      },
    ]);
  }
  return text;
}

async function presentMessage(
  record: ChatMessageRecord,
  viewerId: string,
  readByViewer: ReadonlySet<string>,
  readByPartner: ReadonlySet<string>,
  resolveMediaUrl?: (key: string) => Promise<string | null>,
): Promise<ChatMessageView> {
  const deleted = record.deletedAt !== null;
  const read = deleted
    ? false
    : record.senderId === viewerId
      ? readByPartner.has(record.id)
      : readByViewer.has(record.id);
  const mediaUrl =
    !deleted && record.mediaKey && resolveMediaUrl
      ? await resolveMediaUrl(record.mediaKey)
      : null;
  return {
    id: record.id,
    conversationId: record.conversationId,
    senderId: record.senderId,
    clientId: record.clientId,
    body: record.body,
    mediaUrl,
    mediaType: deleted ? null : record.mediaType,
    voiceDurationMs: deleted ? null : record.voiceDurationMs,
    delivered: record.deliveredAt !== null,
    read,
    edited: record.editedAt !== null,
    deleted,
    createdAt: record.createdAt.toISOString(),
  };
}

async function readSets(
  chats: ChatRepository,
  conversationId: string,
  viewerId: string,
  partnerId: string,
): Promise<{ mine: Set<string>; partner: Set<string> }> {
  const [mine, partner] = await Promise.all([
    chats.findReadMessageIds(conversationId, viewerId),
    chats.findReadMessageIds(conversationId, partnerId),
  ]);
  return { mine, partner };
}

async function getOrCreateConversation(
  chats: ChatRepository,
  homeId: string,
  now: Date,
  ctx?: Parameters<ChatRepository['insertConversation']>[1],
): Promise<ConversationRecord> {
  const existing = await chats.findConversationByHomeId(homeId, ctx);
  if (existing) {
    return existing;
  }
  const conversation: ConversationRecord = {
    id: randomUUID(),
    homeId,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await chats.insertConversation(conversation, ctx);
    return conversation;
  } catch (error) {
    // A concurrent first send won the unique home_id race; adopt its row.
    const winner = await chats.findConversationByHomeId(homeId, ctx);
    if (winner) {
      return winner;
    }
    throw error;
  }
}

export class SendChatMessage {
  constructor(private readonly dependencies: ChatDeps) {}

  async execute(input: {
    userId: string;
    bodyText: unknown;
    clientId?: string | null;
    mediaType?: unknown;
    mediaKey?: unknown;
    voiceDurationMs?: unknown;
    now?: Date;
  }): Promise<SendChatMessageResult> {
    const media = normalizeChatMedia(input);
    let text: string;
    if (media.mediaType) {
      // With an attachment the body is just the caption and may be empty.
      const caption = typeof input.bodyText === 'string' ? input.bodyText.trim() : '';
      if (caption.length > CHAT_RULES.maxBodyLength) {
        throw new ValidationError('Request validation failed', [
          {
            path: 'body.body',
            message: `Message must be at most ${CHAT_RULES.maxBodyLength} characters`,
          },
        ]);
      }
      text = caption;
    } else {
      text = validBody(input.bodyText);
    }
    const now = input.now ?? new Date();
    const { home, partnerId } = await requireLinkedHome(this.dependencies.couples, input.userId);
    if (media.mediaType && media.mediaKey) {
      const purpose = media.mediaType === 'photo' ? 'chat-photo' : 'voice-note';
      if (!mediaKeyBelongsTo(media.mediaKey, home.id, purpose)) {
        throw new ValidationError('Request validation failed', [
          {
            path: 'body.mediaKey',
            message: `Expected a ${purpose} upload for this home`,
          },
        ]);
      }
    }
    const partnerOnline = await this.dependencies.presence.isOnline(partnerId);
    const clientId = input.clientId ?? null;

    const outcome = await this.dependencies.unitOfWork.execute(async (ctx) => {
      const conversation = await getOrCreateConversation(
        this.dependencies.chats,
        home.id,
        now,
        ctx,
      );
      if (clientId) {
        const existing = await this.dependencies.chats.findMessageByClientId(
          input.userId,
          clientId,
          ctx,
        );
        if (existing) {
          return { record: existing, duplicate: true };
        }
      }
      const record: ChatMessageRecord = {
        id: randomUUID(),
        conversationId: conversation.id,
        senderId: input.userId,
        clientId,
        body: text,
        mediaKey: media.mediaKey,
        mediaType: media.mediaType,
        voiceDurationMs: media.voiceDurationMs,
        deliveredAt: partnerOnline ? now : null,
        editedAt: null,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      await this.dependencies.chats.insertMessage(record, ctx);
      return { record, duplicate: false };
    });

    const sets = outcome.duplicate
      ? await readSets(
          this.dependencies.chats,
          outcome.record.conversationId,
          input.userId,
          partnerId,
        )
      : { mine: new Set<string>(), partner: new Set<string>() };
    const resolveMediaUrl = this.dependencies.resolveMediaUrl;
    const forSender = await presentMessage(
      outcome.record,
      input.userId,
      sets.mine,
      sets.partner,
      resolveMediaUrl,
    );

    if (!outcome.duplicate) {
      const forPartner = await presentMessage(
        outcome.record,
        partnerId,
        sets.partner,
        sets.mine,
        resolveMediaUrl,
      );
      this.dependencies.publisher.toUser(partnerId, CHAT_RECEIVED_EVENT, forPartner);
      this.dependencies.publisher.toUser(input.userId, CHAT_RECEIVED_EVENT, forSender);
      if (outcome.record.deliveredAt === null) {
        const sender = await this.dependencies.users.findById(input.userId);
        const partner = await this.dependencies.users.findById(partnerId);
        const locale = partner?.locale;
        const senderName = sender?.displayName ?? notificationText(locale, 'fallback.partnerName');
        await this.dependencies.notifier.notify(partnerId, {
          title: notificationText(locale, 'chat.received', { name: senderName }),
          body: text
            ? truncatePreview(text)
            : notificationText(
                locale,
                media.mediaType === 'photo' ? 'chat.photoPreview' : 'chat.voicePreview',
              ),
          data: { route: 'Chat' },
        });
      }
    }

    return {
      message: forSender,
      delivered: outcome.record.deliveredAt !== null,
      duplicate: outcome.duplicate,
    };
  }
}

export class ListChatMessages {
  constructor(private readonly dependencies: ChatDeps) {}

  async execute(input: {
    userId: string;
    beforeMessageId?: string | null;
    limit?: number;
  }): Promise<ChatHistoryResult> {
    const { home, partnerId } = await requireLinkedHome(this.dependencies.couples, input.userId);
    const conversation = await this.dependencies.chats.findConversationByHomeId(home.id);
    if (!conversation) {
      return { messages: [], nextCursor: null, unreadCount: 0 };
    }
    const limit = Math.min(
      Math.max(1, Math.trunc(input.limit ?? CHAT_RULES.historyDefaultLimit)),
      CHAT_RULES.historyMaxLimit,
    );
    let before: { createdAt: Date; id: string } | undefined;
    if (input.beforeMessageId) {
      const cursor = await this.dependencies.chats.findMessageById(
        conversation.id,
        input.beforeMessageId,
      );
      if (!cursor) {
        throw new NotFoundError('Message not found');
      }
      before = { createdAt: cursor.createdAt, id: cursor.id };
    }
    const rows = await this.dependencies.chats.listMessages({
      conversationId: conversation.id,
      ...(before ? { before } : {}),
      limit: limit + 1,
    });
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).reverse();
    const sets = await readSets(this.dependencies.chats, conversation.id, input.userId, partnerId);
    const unreadCount = await this.dependencies.chats.unreadCount(conversation.id, input.userId);
    return {
      messages: await Promise.all(
        page.map((record) =>
          presentMessage(
            record,
            input.userId,
            sets.mine,
            sets.partner,
            this.dependencies.resolveMediaUrl,
          ),
        ),
      ),
      nextCursor: hasMore && page.length > 0 ? page[0]!.id : null,
      unreadCount,
    };
  }
}

export class GetChatSummary {
  constructor(private readonly dependencies: ChatDeps) {}

  async execute(input: { userId: string }): Promise<ChatSummary> {
    const { home, partnerId } = await requireLinkedHome(this.dependencies.couples, input.userId);
    const [partner, partnerOnline] = await Promise.all([
      this.dependencies.users.findById(partnerId),
      this.dependencies.presence.isOnline(partnerId),
    ]);
    const base = {
      partnerId,
      partnerName: partner?.displayName ?? null,
      partnerOnline,
    };
    const conversation = await this.dependencies.chats.findConversationByHomeId(home.id);
    if (!conversation) {
      return { conversationId: null, lastMessage: null, unreadCount: 0, ...base };
    }
    const [latest, sets, unreadCount] = await Promise.all([
      this.dependencies.chats.findLatestMessage(conversation.id),
      readSets(this.dependencies.chats, conversation.id, input.userId, partnerId),
      this.dependencies.chats.unreadCount(conversation.id, input.userId),
    ]);
    return {
      conversationId: conversation.id,
      lastMessage: latest
        ? await presentMessage(
            latest,
            input.userId,
            sets.mine,
            sets.partner,
            this.dependencies.resolveMediaUrl,
          )
        : null,
      unreadCount,
      ...base,
    };
  }
}

export class MarkChatRead {
  constructor(private readonly dependencies: ChatDeps) {}

  async execute(input: {
    userId: string;
    upToMessageId?: string | null;
    now?: Date;
  }): Promise<MarkChatReadResult> {
    const now = input.now ?? new Date();
    const { home, partnerId } = await requireLinkedHome(this.dependencies.couples, input.userId);
    const conversation = await this.dependencies.chats.findConversationByHomeId(home.id);
    if (!conversation) {
      return { unreadCount: 0, marked: 0 };
    }
    let upTo: { createdAt: Date; id: string } | null = null;
    if (input.upToMessageId) {
      const cursor = await this.dependencies.chats.findMessageById(
        conversation.id,
        input.upToMessageId,
      );
      if (!cursor) {
        throw new NotFoundError('Message not found');
      }
      upTo = { createdAt: cursor.createdAt, id: cursor.id };
    }
    const marked = await this.dependencies.unitOfWork.execute(async (ctx) =>
      this.dependencies.chats.markMessagesRead({
        conversationId: conversation.id,
        readerId: input.userId,
        upTo,
        at: now,
        ctx,
      }),
    );
    const unreadCount = await this.dependencies.chats.unreadCount(conversation.id, input.userId);
    if (marked > 0) {
      const payload = {
        conversationId: conversation.id,
        readerId: input.userId,
        upToMessageId: input.upToMessageId ?? null,
        readAt: now.toISOString(),
      };
      this.dependencies.publisher.toUser(partnerId, CHAT_READ_EVENT, payload);
      this.dependencies.publisher.toUser(input.userId, CHAT_READ_EVENT, payload);
    }
    return { unreadCount, marked };
  }
}

export class EditChatMessage {
  constructor(private readonly dependencies: ChatDeps) {}

  async execute(input: {
    userId: string;
    messageId: string;
    bodyText: unknown;
    now?: Date;
  }): Promise<ChatMessageView> {
    const text = validBody(input.bodyText);
    const now = input.now ?? new Date();
    const { home, partnerId } = await requireLinkedHome(this.dependencies.couples, input.userId);
    const conversation = await this.dependencies.chats.findConversationByHomeId(home.id);
    if (!conversation) {
      throw new NotFoundError('Message not found');
    }
    const message = await this.dependencies.chats.findMessageById(conversation.id, input.messageId);
    if (!message) {
      throw new NotFoundError('Message not found');
    }
    if (message.senderId !== input.userId) {
      throw new AuthorizationError('You can only edit your own messages');
    }
    if (message.deletedAt) {
      throw new ConflictError('This message was deleted');
    }
    if (message.mediaType) {
      throw new ConflictError('Photo and voice messages cannot be edited');
    }
    if (now.getTime() - message.createdAt.getTime() > CHAT_RULES.editWindowMs) {
      throw new ConflictError('Messages can be edited within 15 minutes of sending');
    }
    const updated: ChatMessageRecord = {
      ...message,
      body: text,
      editedAt: now,
      updatedAt: now,
    };
    await this.dependencies.unitOfWork.execute(async (ctx) =>
      this.dependencies.chats.saveMessage(updated, ctx),
    );
    const sets = await readSets(this.dependencies.chats, conversation.id, input.userId, partnerId);
    const resolveMediaUrl = this.dependencies.resolveMediaUrl;
    const forSender = await presentMessage(
      updated,
      input.userId,
      sets.mine,
      sets.partner,
      resolveMediaUrl,
    );
    const forPartner = await presentMessage(
      updated,
      partnerId,
      sets.partner,
      sets.mine,
      resolveMediaUrl,
    );
    this.dependencies.publisher.toUser(partnerId, CHAT_EDITED_EVENT, forPartner);
    this.dependencies.publisher.toUser(input.userId, CHAT_EDITED_EVENT, forSender);
    return forSender;
  }
}

export class DeleteChatMessage {
  constructor(private readonly dependencies: ChatDeps) {}

  async execute(input: {
    userId: string;
    messageId: string;
    now?: Date;
  }): Promise<ChatMessageView> {
    const now = input.now ?? new Date();
    const { home, partnerId } = await requireLinkedHome(this.dependencies.couples, input.userId);
    const conversation = await this.dependencies.chats.findConversationByHomeId(home.id);
    if (!conversation) {
      throw new NotFoundError('Message not found');
    }
    const message = await this.dependencies.chats.findMessageById(conversation.id, input.messageId);
    if (!message) {
      throw new NotFoundError('Message not found');
    }
    if (message.senderId !== input.userId) {
      throw new AuthorizationError('You can only delete your own messages');
    }
    const sets = await readSets(this.dependencies.chats, conversation.id, input.userId, partnerId);
    if (message.deletedAt) {
      return presentMessage(
        message,
        input.userId,
        sets.mine,
        sets.partner,
        this.dependencies.resolveMediaUrl,
      );
    }
    const tombstone: ChatMessageRecord = {
      ...message,
      body: '',
      deletedAt: now,
      updatedAt: now,
    };
    await this.dependencies.unitOfWork.execute(async (ctx) =>
      this.dependencies.chats.saveMessage(tombstone, ctx),
    );
    const payload = {
      conversationId: conversation.id,
      messageId: message.id,
      senderId: input.userId,
      deletedAt: now.toISOString(),
    };
    this.dependencies.publisher.toUser(partnerId, CHAT_DELETED_EVENT, payload);
    this.dependencies.publisher.toUser(input.userId, CHAT_DELETED_EVENT, payload);
    return presentMessage(
      tombstone,
      input.userId,
      sets.mine,
      sets.partner,
      this.dependencies.resolveMediaUrl,
    );
  }
}
