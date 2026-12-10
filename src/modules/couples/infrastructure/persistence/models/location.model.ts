import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface UserLocationRow {
  userId: string;
  homeId: string;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  cityName: string | null;
  geocodeLatitude: number | null;
  geocodeLongitude: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export class UserLocationModel extends Model<UserLocationRow> {
  declare userId: string;
  declare homeId: string;
  declare latitude: number;
  declare longitude: number;
  declare accuracyM: number | null;
  declare cityName: string | null;
  declare geocodeLatitude: number | null;
  declare geocodeLongitude: number | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export function initLocationModel(sequelize: Sequelize): void {
  UserLocationModel.init(
    {
      userId: { type: DataTypes.UUID, primaryKey: true, allowNull: false, field: 'user_id' },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      latitude: { type: DataTypes.DOUBLE, allowNull: false },
      longitude: { type: DataTypes.DOUBLE, allowNull: false },
      accuracyM: { type: DataTypes.DOUBLE, allowNull: true, field: 'accuracy_m' },
      cityName: { type: DataTypes.STRING(200), allowNull: true, field: 'city_name' },
      geocodeLatitude: {
        type: DataTypes.DOUBLE,
        allowNull: true,
        field: 'geocode_latitude',
      },
      geocodeLongitude: {
        type: DataTypes.DOUBLE,
        allowNull: true,
        field: 'geocode_longitude',
      },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'user_locations', modelName: 'UserLocation', underscored: true },
  );
}
