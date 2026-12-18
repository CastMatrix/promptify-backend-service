import { Op, QueryTypes, type Sequelize, type WhereOptions } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type { ChatMessageRecord, ConversationRecord } from '@/modules/couples/domain/chat';
import type {
  ChatHistoryQuery,
  ChatRepository,
} from '@/modules/couples/domain/repositories/chat-repository';
import {
  ChatConversationModel,
  ChatMessageModel,
  type ChatMessageRow,
  type ConversationRow,
} from '@/modules/couples/infrastructure/persistence/models/chat.model';

function toConversation(row: ConversationRow): ConversationRecord {
  return {
    id: row.id,
    homeId: row.homeId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toMessage(row: ChatMessageRow): ChatMessageRecord {
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    clientId: row.clientId,
    body: row.body,
    mediaKey: row.mediaKey ?? null,
    mediaType: row.mediaType === 'photo' || row.mediaType === 'voice' ? row.mediaType : null,
    voiceDurationMs: row.voiceDurationMs ?? null,
    deliveredAt: row.deliveredAt,
    editedAt: row.editedAt,
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class SequelizeChatRepository implements ChatRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async findConversationByHomeId(
    homeId: string,
    ctx?: PersistenceContext,
  ): Promise<ConversationRecord | null> {
    const row = await ChatConversationModel.findOne({
      where: { homeId },
      transaction: unwrapTransaction(ctx),
    });
    return row ? toConversation(row) : null;
  }

  async insertConversation(
    conversation: ConversationRecord,
    ctx?: PersistenceContext,
  ): Promise<void> {
    await ChatConversationModel.create(
      {
        id: conversation.id,
        homeId: conversation.homeId,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async findMessageByClientId(
    senderId: string,
    clientId: string,
    ctx?: PersistenceContext,
  ): Promise<ChatMessageRecord | null> {
    const row = await ChatMessageModel.findOne({
      where: { senderId, clientId },
      transaction: unwrapTransaction(ctx),
    });
    return row ? toMessage(row) : null;
  }

  async findMessageById(
    conversationId: string,
    messageId: string,
    ctx?: PersistenceContext,
  ): Promise<ChatMessageRecord | null> {
    const row = await ChatMessageModel.findOne({
      where: { id: messageId, conversationId },
      transaction: unwrapTransaction(ctx),
    });
    return row ? toMessage(row) : null;
  }

  async insertMessage(message: ChatMessageRecord, ctx?: PersistenceContext): Promise<void> {
    await ChatMessageModel.create(
      {
        id: message.id,
        conversationId: message.conversationId,
        senderId: message.senderId,
        clientId: message.clientId,
        body: message.body,
        mediaKey: message.mediaKey,
        mediaType: message.mediaType,
        voiceDurationMs: message.voiceDurationMs,
        deliveredAt: message.deliveredAt,
        editedAt: message.editedAt,
        deletedAt: message.deletedAt,
        createdAt: message.createdAt,
        updatedAt: message.updatedAt,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async saveMessage(message: ChatMessageRecord, ctx?: PersistenceContext): Promise<void> {
    const row = await ChatMessageModel.findByPk(message.id, {
      transaction: unwrapTransaction(ctx),
    });
    if (!row) {
      return;
    }
    await row.update(
      {
        body: message.body,
        mediaKey: message.mediaKey,
        mediaType: message.mediaType,
        voiceDurationMs: message.voiceDurationMs,
        deliveredAt: message.deliveredAt,
        editedAt: message.editedAt,
        deletedAt: message.deletedAt,
        updatedAt: message.updatedAt,
      },
      { transaction: unwrapTransaction(ctx) },
    );
  }

  async listMessages(
    query: ChatHistoryQuery,
    ctx?: PersistenceContext,
  ): Promise<ChatMessageRecord[]> {
    const where: WhereOptions<ChatMessageRow> = query.before
      ? {
          conversationId: query.conversationId,
          [Op.or]: [
            { createdAt: { [Op.lt]: query.before.createdAt } },
            {
              createdAt: query.before.createdAt,
              id: { [Op.lt]: query.before.id },
            },
          ],
        }
      : { conversationId: query.conversationId };
    const rows = await ChatMessageModel.findAll({
      where,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: query.limit,
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => toMessage(row));
  }

  async findLatestMessage(
    conversationId: string,
    ctx?: PersistenceContext,
  ): Promise<ChatMessageRecord | null> {
    const row = await ChatMessageModel.findOne({
      where: { conversationId },
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      transaction: unwrapTransaction(ctx),
    });
    return row ? toMessage(row) : null;
  }

  async findReadMessageIds(
    conversationId: string,
    userId: string,
    ctx?: PersistenceContext,
  ): Promise<Set<string>> {
    const rows = await this.sequelize.query<{ messageId: string }>(
      `SELECT r.message_id AS "messageId"
       FROM chat_message_reads r
       JOIN chat_messages m ON m.id = r.message_id
       WHERE m.conversation_id = :conversationId AND r.user_id = :userId`,
      {
        replacements: { conversationId, userId },
        type: QueryTypes.SELECT,
        transaction: unwrapTransaction(ctx),
      },
    );
    return new Set(rows.map((row) => row.messageId));
  }

  async markMessagesRead(input: {
    conversationId: string;
    readerId: string;
    upTo: { createdAt: Date; id: string } | null;
    at: Date;
    ctx?: PersistenceContext;
  }): Promise<number> {
    const transaction = unwrapTransaction(input.ctx);
    const sql = `
      INSERT INTO chat_message_reads (message_id, user_id, read_at)
      SELECT m.id, :readerId, :at
      FROM chat_messages m
      WHERE m.conversation_id = :conversationId
        AND m.sender_id <> :readerId
        AND m.deleted_at IS NULL
        AND (
          :upToCreatedAt IS NULL
          OR (m.created_at, m.id) <= (:upToCreatedAt, :upToId)
        )
      ON CONFLICT (message_id, user_id) DO NOTHING
    `;
    const result = await this.sequelize.query(sql, {
      replacements: {
        readerId: input.readerId,
        at: input.at,
        conversationId: input.conversationId,
        upToCreatedAt: input.upTo?.createdAt ?? null,
        upToId: input.upTo?.id ?? null,
      },
      type: QueryTypes.INSERT,
      transaction,
    });
    // pg reports affected rows on the insert result for raw queries.
    const affected = Array.isArray(result) ? result[1] : undefined;
    return typeof affected === 'number' ? affected : 0;
  }

  async unreadCount(
    conversationId: string,
    userId: string,
    ctx?: PersistenceContext,
  ): Promise<number> {
    const sql = `
      SELECT COUNT(*)::int AS count
      FROM chat_messages m
      WHERE m.conversation_id = :conversationId
        AND m.sender_id <> :userId
        AND m.deleted_at IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM chat_message_reads r
          WHERE r.message_id = m.id AND r.user_id = :userId
        )
    `;
    const rows = await this.sequelize.query<{ count: number }>(sql, {
      replacements: { conversationId, userId },
      type: QueryTypes.SELECT,
      transaction: unwrapTransaction(ctx),
    });
    return rows[0]?.count ?? 0;
  }

  async deleteByHomeId(homeId: string, ctx?: PersistenceContext): Promise<void> {
    const transaction = unwrapTransaction(ctx);
    const conversation = await ChatConversationModel.findOne({
      where: { homeId },
      attributes: ['id'],
      transaction,
    });
    if (!conversation) {
      return;
    }
    // Reads and messages cascade from the conversation row.
    await ChatConversationModel.destroy({
      where: { id: conversation.id },
      transaction,
    });
  }
}
