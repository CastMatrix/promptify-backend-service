import { DataTypes, Model, type Sequelize } from 'sequelize';

export class WishModel extends Model {
  declare id: string;
  declare homeId: string;
  declare createdBy: string;
  declare title: string;
  declare description: string | null;
  declare category: string;
  declare ownership: string;
  declare visibility: string;
  declare priority: string;
  declare status: string;
  declare targetDate: string | null;
  declare estimatedBudget: number | null;
  declare currency: string | null;
  declare location: string | null;
  declare personalNote: string | null;
  declare coverKey: string | null;
  declare plannedAt: Date | null;
  declare memoryId: string | null;
  declare completedAt: Date | null;
  declare deletedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class WishMediaModel extends Model {
  declare id: string;
  declare wishId: string;
  declare mediaKey: string;
  declare uploadedBy: string;
  declare createdAt: Date;
}

export class WishReactionModel extends Model {
  declare id: string;
  declare wishId: string;
  declare userId: string;
  declare reaction: string;
  declare createdAt: Date;
}

export class WishCommentModel extends Model {
  declare id: string;
  declare wishId: string;
  declare userId: string;
  declare body: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class WishHistoryModel extends Model {
  declare id: string;
  declare wishId: string;
  declare changedBy: string;
  declare previousStatus: string | null;
  declare newStatus: string;
  declare createdAt: Date;
}

export class WishMatchModel extends Model {
  declare id: string;
  declare homeId: string;
  declare firstWishId: string;
  declare secondWishId: string;
  declare similarity: number;
  declare status: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class WishSurpriseModel extends Model {
  declare wishId: string;
  declare plannerUserId: string;
  declare status: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initWishlistModels(sequelize: Sequelize): void {
  WishModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      createdBy: { type: DataTypes.UUID, allowNull: false, field: 'created_by' },
      title: { type: DataTypes.STRING(80), allowNull: false },
      description: { type: DataTypes.STRING(500), allowNull: true },
      category: { type: DataTypes.STRING(16), allowNull: false },
      ownership: { type: DataTypes.STRING(16), allowNull: false },
      visibility: { type: DataTypes.STRING(16), allowNull: false },
      priority: { type: DataTypes.STRING(16), allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false },
      targetDate: { type: DataTypes.DATEONLY, allowNull: true, field: 'target_date' },
      estimatedBudget: { type: DataTypes.INTEGER, allowNull: true, field: 'estimated_budget' },
      currency: { type: DataTypes.STRING(8), allowNull: true },
      location: { type: DataTypes.STRING(120), allowNull: true },
      personalNote: { type: DataTypes.STRING(280), allowNull: true, field: 'personal_note' },
      coverKey: { type: DataTypes.STRING(512), allowNull: true, field: 'cover_key' },
      plannedAt: { type: DataTypes.DATE, allowNull: true, field: 'planned_at' },
      memoryId: { type: DataTypes.UUID, allowNull: true, field: 'memory_id' },
      completedAt: { type: DataTypes.DATE, allowNull: true, field: 'completed_at' },
      deletedAt: { type: DataTypes.DATE, allowNull: true, field: 'deleted_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'wishes', modelName: 'Wish', underscored: true },
  );
  WishMediaModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      wishId: { type: DataTypes.UUID, allowNull: false, field: 'wish_id' },
      mediaKey: { type: DataTypes.STRING(512), allowNull: false, field: 'media_key' },
      uploadedBy: { type: DataTypes.UUID, allowNull: false, field: 'uploaded_by' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
    },
    {
      sequelize,
      tableName: 'wish_media',
      modelName: 'WishMedia',
      underscored: true,
      updatedAt: false,
    },
  );
  WishReactionModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      wishId: { type: DataTypes.UUID, allowNull: false, field: 'wish_id' },
      userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
      reaction: { type: DataTypes.STRING(16), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
    },
    {
      sequelize,
      tableName: 'wish_reactions',
      modelName: 'WishReaction',
      underscored: true,
      updatedAt: false,
    },
  );
  WishCommentModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      wishId: { type: DataTypes.UUID, allowNull: false, field: 'wish_id' },
      userId: { type: DataTypes.UUID, allowNull: false, field: 'user_id' },
      body: { type: DataTypes.STRING(280), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'wish_comments', modelName: 'WishComment', underscored: true },
  );
  WishHistoryModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      wishId: { type: DataTypes.UUID, allowNull: false, field: 'wish_id' },
      changedBy: { type: DataTypes.UUID, allowNull: false, field: 'changed_by' },
      previousStatus: { type: DataTypes.STRING(16), allowNull: true, field: 'previous_status' },
      newStatus: { type: DataTypes.STRING(16), allowNull: false, field: 'new_status' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
    },
    {
      sequelize,
      tableName: 'wish_status_history',
      modelName: 'WishHistory',
      underscored: true,
      updatedAt: false,
    },
  );
  WishMatchModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      firstWishId: { type: DataTypes.UUID, allowNull: false, field: 'first_wish_id' },
      secondWishId: { type: DataTypes.UUID, allowNull: false, field: 'second_wish_id' },
      similarity: { type: DataTypes.FLOAT, allowNull: false },
      status: { type: DataTypes.STRING(16), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'wish_matches', modelName: 'WishMatch', underscored: true },
  );
  WishSurpriseModel.init(
    {
      wishId: { type: DataTypes.UUID, primaryKey: true, field: 'wish_id' },
      plannerUserId: { type: DataTypes.UUID, allowNull: false, field: 'planner_user_id' },
      status: { type: DataTypes.STRING(16), allowNull: false },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'wish_surprises', modelName: 'WishSurprise', underscored: true },
  );
}
