import { DataTypes, Model, type Sequelize } from 'sequelize';

/** Row in spotify_connections. Tokens are server-side only and are redacted from logs. */

export class SpotifyConnectionModel extends Model {
  declare id: string;
  declare userId: string;
  declare spotifyUserId: string;
  declare displayName: string | null;
  declare accessToken: string;
  declare refreshToken: string;
  declare expiresAt: Date;
  declare scope: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initSpotifyModels(sequelize: Sequelize): void {
  SpotifyConnectionModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false, unique: true },
      spotifyUserId: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      displayName: { type: DataTypes.STRING(255), allowNull: true },
      accessToken: { type: DataTypes.TEXT, allowNull: false },
      refreshToken: { type: DataTypes.TEXT, allowNull: false },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      scope: { type: DataTypes.TEXT, allowNull: false },
    },
    {
      sequelize,
      tableName: 'spotify_connections',
      modelName: 'SpotifyConnection',
      underscored: true,
    },
  );
}
