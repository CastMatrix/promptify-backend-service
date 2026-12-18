import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface ConversationRow {
  id: string;
  homeId: string;
  createdAt: Date;
  updatedAt: Date;
}

export class ChatConversationModel extends Model<ConversationRow> {
  declare id: string;
  declare homeId: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface ChatMessageRow {
  id: string;
  conversationId: string;
  senderId: string;
  clientId: string | null;
  body: string;
  mediaKey: string | null;
  mediaType: string | null;
  voiceDurationMs: number | null;
  deliveredAt: Date | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class ChatMessageModel extends Model<ChatMessageRow> {
  declare id: string;
  declare conversationId: string;
  declare senderId: string;
  declare clientId: string | null;
  declare body: string;
  declare mediaKey: string | null;
  declare mediaType: string | null;
  declare voiceDurationMs: number | null;
  declare deliveredAt: Date | null;
  declare editedAt: Date | null;
  declare deletedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export interface ChatMessageReadRow {
  messageId: string;
  userId: string;
  readAt: Date;
}

export class ChatMessageReadModel extends Model<ChatMessageReadRow> {
  declare messageId: string;
  declare userId: string;
  declare readAt: Date;
}

export function initChatModels(sequelize: Sequelize): void {
  ChatConversationModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    {
      sequelize,
      tableName: 'conversations',
      modelName: 'ChatConversation',
      underscored: true,
    },
  );
  ChatMessageModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      conversationId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'conversation_id',
      },
      senderId: { type: DataTypes.UUID, allowNull: false, field: 'sender_id' },
      clientId: { type: DataTypes.STRING(100), allowNull: true, field: 'client_id' },
      body: { type: DataTypes.TEXT, allowNull: false },
      mediaKey: { type: DataTypes.STRING(512), allowNull: true, field: 'media_key' },
      mediaType: { type: DataTypes.STRING(16), allowNull: true, field: 'media_type' },
      voiceDurationMs: { type: DataTypes.INTEGER, allowNull: true, field: 'voice_duration_ms' },
      deliveredAt: { type: DataTypes.DATE, allowNull: true, field: 'delivered_at' },
      editedAt: { type: DataTypes.DATE, allowNull: true, field: 'edited_at' },
      deletedAt: { type: DataTypes.DATE, allowNull: true, field: 'deleted_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    {
      sequelize,
      tableName: 'chat_messages',
      modelName: 'ChatMessage',
      underscored: true,
    },
  );
  ChatMessageReadModel.init(
    {
      messageId: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        field: 'message_id',
      },
      userId: {
        type: DataTypes.UUID,
        primaryKey: true,
        allowNull: false,
        field: 'user_id',
      },
      readAt: { type: DataTypes.DATE, allowNull: false, field: 'read_at' },
    },
    {
      sequelize,
      tableName: 'chat_message_reads',
      modelName: 'ChatMessageRead',
      underscored: true,
    },
  );
}
