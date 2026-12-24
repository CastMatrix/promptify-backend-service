import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface CoDrawSessionRow {
  homeId: string;
  strokes: unknown;
  revision: number;
  createdAt: Date;
  updatedAt: Date;
}

export class CoDrawSessionModel extends Model<CoDrawSessionRow> {
  declare homeId: string;
  declare strokes: unknown;
  declare revision: number;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initCoDrawModels(sequelize: Sequelize): void {
  CoDrawSessionModel.init(
    {
      homeId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'home_id' },
      strokes: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
      revision: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'codraw_sessions', modelName: 'CoDrawSession', underscored: true },
  );
}
