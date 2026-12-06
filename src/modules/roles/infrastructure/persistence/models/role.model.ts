import { DataTypes, Model, type Sequelize } from 'sequelize';

export class RoleModel extends Model {
  declare id: string;
  declare name: string;
  declare description: string;
  declare isSystem: boolean;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class PermissionModel extends Model {
  declare id: string;
  declare name: string;
  declare description: string;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class UserRoleModel extends Model {
  declare userId: string;
  declare roleId: string;
  declare createdAt: Date;
}

export class RolePermissionModel extends Model {
  declare roleId: string;
  declare permissionId: string;
  declare createdAt: Date;
}

export function initRoleModels(sequelize: Sequelize): void {
  RoleModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      name: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: false },
      isSystem: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    { sequelize, tableName: 'roles', modelName: 'Role', underscored: true },
  );

  PermissionModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
      name: { type: DataTypes.STRING(100), allowNull: false, unique: true },
      description: { type: DataTypes.TEXT, allowNull: false },
    },
    { sequelize, tableName: 'permissions', modelName: 'Permission', underscored: true },
  );

  UserRoleModel.init(
    {
      userId: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      roleId: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    },
    {
      sequelize,
      tableName: 'user_roles',
      modelName: 'UserRole',
      underscored: true,
      updatedAt: false,
    },
  );

  RolePermissionModel.init(
    {
      roleId: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
      permissionId: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    },
    {
      sequelize,
      tableName: 'role_permissions',
      modelName: 'RolePermission',
      underscored: true,
      updatedAt: false,
    },
  );
}
