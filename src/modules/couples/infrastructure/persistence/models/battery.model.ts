import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface BatteryLevelRow {
  userId: string;
  homeId: string;
  level: number;
  isCharging: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export class BatteryLevelModel extends Model<BatteryLevelRow> {
  declare userId: string;
  declare homeId: string;
  declare level: number;
  declare isCharging: boolean;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initBatteryModel(sequelize: Sequelize): void {
  BatteryLevelModel.init(
    {
      userId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'user_id' },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      level: { type: DataTypes.INTEGER, allowNull: false },
      isCharging: { type: DataTypes.BOOLEAN, allowNull: false, field: 'is_charging' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'battery_levels', modelName: 'BatteryLevel', underscored: true },
  );
}
