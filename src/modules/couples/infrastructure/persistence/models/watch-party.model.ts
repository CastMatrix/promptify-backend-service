import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface WatchPartyStateRow {
  homeId: string;
  platform: string;
  title: string;
  aReady: boolean;
  bReady: boolean;
  phase: string;
  startsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class WatchPartyStateModel extends Model<WatchPartyStateRow> {
  declare homeId: string;
  declare platform: string;
  declare title: string;
  declare aReady: boolean;
  declare bReady: boolean;
  declare phase: string;
  declare startsAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initWatchPartyModels(sequelize: Sequelize): void {
  WatchPartyStateModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      platform: { type: DataTypes.STRING(32), allowNull: false, defaultValue: 'Netflix' },
      title: { type: DataTypes.STRING(120), allowNull: false, defaultValue: '' },
      aReady: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'a_ready' },
      bReady: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false, field: 'b_ready' },
      phase: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'idle' },
      startsAt: { type: DataTypes.DATE, allowNull: true, field: 'starts_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'watch_party_states', modelName: 'WatchPartyState', underscored: true },
  );
}
