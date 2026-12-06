import { DataTypes, Model, type Sequelize } from 'sequelize';

export class SessionModel extends Model {
  declare id: string;
  declare userId: string;
  declare revokedAt: Date | null;
  declare revokedReason: string | null;
  declare expiresAt: Date;
  declare userAgent: string | null;
  declare ipAddress: string | null;
  declare lastUsedAt: Date;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class RefreshTokenModel extends Model {
  declare id: string;
  declare sessionId: string;
  declare userId: string;
  declare tokenHash: string;
  declare expiresAt: Date;
  declare revokedAt: Date | null;
  declare replacedById: string | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class OAuthAccountModel extends Model {
  declare id: string;
  declare userId: string;
  declare provider: string;
  declare providerUserId: string;
  declare email: string | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initAuthModels(sequelize: Sequelize): void {
  SessionModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      revokedAt: { type: DataTypes.DATE, allowNull: true },
      revokedReason: { type: DataTypes.STRING(50), allowNull: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      userAgent: { type: DataTypes.STRING(512), allowNull: true },
      ipAddress: { type: DataTypes.STRING(64), allowNull: true },
      lastUsedAt: { type: DataTypes.DATE, allowNull: false },
    },
    { sequelize, tableName: 'sessions', modelName: 'Session', underscored: true },
  );

  RefreshTokenModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      sessionId: { type: DataTypes.UUID, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      revokedAt: { type: DataTypes.DATE, allowNull: true },
      replacedById: { type: DataTypes.UUID, allowNull: true },
    },
    { sequelize, tableName: 'refresh_tokens', modelName: 'RefreshToken', underscored: true },
  );

  OAuthAccountModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      provider: { type: DataTypes.STRING(32), allowNull: false },
      providerUserId: { type: DataTypes.STRING(255), allowNull: false },
      email: { type: DataTypes.STRING(320), allowNull: true },
    },
    { sequelize, tableName: 'oauth_accounts', modelName: 'OAuthAccount', underscored: true },
  );
}
