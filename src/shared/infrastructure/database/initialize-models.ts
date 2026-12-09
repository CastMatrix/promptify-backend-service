import type { Sequelize } from 'sequelize';
import {
  UserModel,
  initUserModel,
} from '@/modules/users/infrastructure/persistence/models/user.model';
import {
  PermissionModel,
  RoleModel,
  RolePermissionModel,
  UserRoleModel,
  initRoleModels,
} from '@/modules/roles/infrastructure/persistence/models/role.model';
import {
  OAuthAccountModel,
  RefreshTokenModel,
  SessionModel,
  initAuthModels,
} from '@/modules/auth/infrastructure/persistence/models/auth.model';
import { initCoupleModels } from '@/modules/couples/infrastructure/persistence/models/couple.model';
import { initSpotifyModels } from '@/modules/spotify/infrastructure/persistence/models/spotify-connection.model';

let initialized = false;

export function initializeModels(sequelize: Sequelize): void {
  if (initialized) {
    return;
  }
  initRoleModels(sequelize);
  initUserModel(sequelize);
  initAuthModels(sequelize);
  initCoupleModels(sequelize);
  initSpotifyModels(sequelize);

  UserModel.belongsToMany(RoleModel, {
    through: UserRoleModel,
    foreignKey: 'userId',
    otherKey: 'roleId',
  });
  RoleModel.belongsToMany(UserModel, {
    through: UserRoleModel,
    foreignKey: 'roleId',
    otherKey: 'userId',
  });
  RoleModel.belongsToMany(PermissionModel, {
    through: RolePermissionModel,
    foreignKey: 'roleId',
    otherKey: 'permissionId',
  });
  PermissionModel.belongsToMany(RoleModel, {
    through: RolePermissionModel,
    foreignKey: 'permissionId',
    otherKey: 'roleId',
  });
  SessionModel.belongsTo(UserModel, { foreignKey: 'userId' });
  RefreshTokenModel.belongsTo(SessionModel, { foreignKey: 'sessionId' });
  RefreshTokenModel.belongsTo(UserModel, { foreignKey: 'userId' });
  OAuthAccountModel.belongsTo(UserModel, { foreignKey: 'userId' });

  initialized = true;
}
