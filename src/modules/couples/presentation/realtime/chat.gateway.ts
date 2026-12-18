import type { Socket } from 'socket.io';
import {
  bindSocketHandler,
  type SocketHandlerOptions,
} from '@/shared/presentation/realtime/socket-handler';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import { partnerIdOf } from '@/modules/couples/domain/types';
import {
  CHAT_DELETE_EVENT,
  CHAT_EDIT_EVENT,
  CHAT_MARK_READ_EVENT,
  CHAT_SEND_EVENT,
  CHAT_TYPING_EVENT,
  type DeleteChatMessage,
  type EditChatMessage,
  type MarkChatRead,
  type SendChatMessage,
} from '@/modules/couples/application/use-cases/chat';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';
import {
  chatDeletePayloadSchema,
  chatEditPayloadSchema,
  chatMarkReadPayloadSchema,
  chatSendPayloadSchema,
  chatTypingPayloadSchema,
} from '@/modules/couples/presentation/validators/couple.validators';

export const CHAT_SOCKET_EVENTS = {
  send: CHAT_SEND_EVENT,
  markRead: CHAT_MARK_READ_EVENT,
  edit: CHAT_EDIT_EVENT,
  delete: CHAT_DELETE_EVENT,
  typing: CHAT_TYPING_EVENT,
} as const;

/**
 * Realtime partner chat. Every operation re-derives the recipient from
 * the caller's linked home inside the use cases (or, for typing, here),
 * so a socket can never address another home's conversation. Typing is
 * forwarded ephemeral­ly to the partner only and never stored.
 */
export class ChatGateway {
  constructor(
    private readonly dependencies: {
      couples: CoupleRepository;
      publisher: RealtimePublisher;
      sendMessage: SendChatMessage;
      markRead: MarkChatRead;
      editMessage: EditChatMessage;
      deleteMessage: DeleteChatMessage;
    },
  ) {}

  register(socket: Socket, userId: string, handler: SocketHandlerOptions): void {
    bindSocketHandler(socket, CHAT_SOCKET_EVENTS.send, handler, async (payload) => {
      const parsed = chatSendPayloadSchema.parse(payload);
      return this.dependencies.sendMessage.execute({
        userId,
        bodyText: parsed.body,
        clientId: parsed.clientId ?? null,
        mediaType: parsed.mediaType,
        mediaKey: parsed.mediaKey,
        voiceDurationMs: parsed.voiceDurationMs,
      });
    });

    bindSocketHandler(socket, CHAT_SOCKET_EVENTS.markRead, handler, async (payload) => {
      const parsed = chatMarkReadPayloadSchema.parse(payload);
      return this.dependencies.markRead.execute({
        userId,
        upToMessageId: parsed.upToMessageId ?? null,
      });
    });

    bindSocketHandler(socket, CHAT_SOCKET_EVENTS.edit, handler, async (payload) => {
      const parsed = chatEditPayloadSchema.parse(payload);
      return this.dependencies.editMessage.execute({
        userId,
        messageId: parsed.messageId,
        bodyText: parsed.body,
      });
    });

    bindSocketHandler(socket, CHAT_SOCKET_EVENTS.delete, handler, async (payload) => {
      const parsed = chatDeletePayloadSchema.parse(payload);
      return this.dependencies.deleteMessage.execute({
        userId,
        messageId: parsed.messageId,
      });
    });

    bindSocketHandler(socket, CHAT_SOCKET_EVENTS.typing, handler, async (payload) => {
      const parsed = chatTypingPayloadSchema.parse(payload);
      const home = await this.dependencies.couples.findActiveForUser(userId);
      const partnerId = home ? partnerIdOf(home, userId) : null;
      if (home?.status === 'linked' && partnerId) {
        this.dependencies.publisher.toUser(partnerId, CHAT_TYPING_EVENT, {
          fromUserId: userId,
          isTyping: parsed.isTyping,
        });
      }
      return { forwarded: Boolean(partnerId) };
    });
  }
}
