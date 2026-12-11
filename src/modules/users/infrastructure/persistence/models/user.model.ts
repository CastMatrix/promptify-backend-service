import { DataTypes, Model, type Sequelize } from 'sequelize';

export interface UserRow {
  id: string;
  email: string;
  name: string;
  locale: string;
  avatarKey: string | null;
  passwordHash: string | null;
  status: string;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export class UserModel extends Model<UserRow, Omit<UserRow, 'deletedAt'>> implements UserRow {
  declare id: string;
  declare email: string;
  declare name: string;
  declare locale: string;
  declare avatarKey: string | null;
  declare passwordHash: string | null;
  declare status: string;
  declare lastLoginAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
  declare deletedAt: Date | null;
}

export function initUserModel(sequelize: Sequelize): void {
  UserModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      email: { type: DataTypes.STRING(320), allowNull: false },
      name: { type: DataTypes.STRING(100), allowNull: false },
      locale: { type: DataTypes.STRING(10), allowNull: false, defaultValue: 'en' },
      avatarKey: { type: DataTypes.STRING(300), allowNull: true },
      passwordHash: { type: DataTypes.STRING(255), allowNull: true },
      status: { type: DataTypes.STRING(20), allowNull: false },
      lastLoginAt: { type: DataTypes.DATE, allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false },
      updatedAt: { type: DataTypes.DATE, allowNull: false },
      deletedAt: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      tableName: 'users',
      modelName: 'User',
      underscored: true,
      paranoid: true,
    },
  );
}
