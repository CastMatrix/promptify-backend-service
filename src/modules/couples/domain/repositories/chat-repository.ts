import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type {
  ChatMessageRecord,
  ConversationRecord,
  MessageCursor,
} from '@/modules/couples/domain/chat';

export interface ChatHistoryQuery {
  conversationId: string;
  before?: MessageCursor;
  limit: number;
}

/**
 * Storage for the one partner conversation per home. Participants are
 * always derived from the home server-side; nothing here trusts a
 * client-supplied recipient.
 */
export interface ChatRepository {
  findConversationByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<ConversationRecord | null>;
  insertConversation(conversation: ConversationRecord, ctx?: PersistenceContext): Promise<void>;
  findMessageByClientId(
    senderId: string,
    clientId: string,
    ctx?: PersistenceContext,
  ): Promise<ChatMessageRecord | null>;
  findMessageById(
    conversationId: string,
    messageId: string,
    ctx?: PersistenceContext,
  ): Promise<ChatMessageRecord | null>;
  insertMessage(message: ChatMessageRecord, ctx?: PersistenceContext): Promise<void>;
  saveMessage(message: ChatMessageRecord, ctx?: PersistenceContext): Promise<void>;
  /** Newest first; the caller reverses for display. */
  listMessages(query: ChatHistoryQuery, ctx?: PersistenceContext): Promise<ChatMessageRecord[]>;
  findLatestMessage(
    conversationId: string,
    ctx?: PersistenceContext,
  ): Promise<ChatMessageRecord | null>;
  /** Ids of messages in this conversation that `userId` has read. */
  findReadMessageIds(
    conversationId: string,
    userId: string,
    ctx?: PersistenceContext,
  ): Promise<Set<string>>;
  /**
   * Records reads for every partner message up to `upTo` (inclusive),
   * or all partner messages when `upTo` is null. Returns how many were
   * newly marked.
   */
  markMessagesRead(input: {
    conversationId: string;
    readerId: string;
    upTo: MessageCursor | null;
    at: Date;
    ctx?: PersistenceContext;
  }): Promise<number>;
  unreadCount(conversationId: string, userId: string, ctx?: PersistenceContext): Promise<number>;
  deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void>;
}
