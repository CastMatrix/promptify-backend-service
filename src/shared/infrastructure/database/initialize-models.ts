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
import { initLocationModel } from '@/modules/couples/infrastructure/persistence/models/location.model';
import { initBatteryModel } from '@/modules/couples/infrastructure/persistence/models/battery.model';
import { initDecisionModels } from '@/modules/couples/infrastructure/persistence/models/decision.model';
import { initCapsuleModels } from '@/modules/couples/infrastructure/persistence/models/capsule.model';
import { initMomentModels } from '@/modules/couples/infrastructure/persistence/models/moment.model';
import { initWatchPartyModels } from '@/modules/couples/infrastructure/persistence/models/watch-party.model';
import { initTriviaModels } from '@/modules/couples/infrastructure/persistence/models/trivia.model';
import { initTelepathyModels } from '@/modules/couples/infrastructure/persistence/models/telepathy.model';
import { initScratchModels } from '@/modules/couples/infrastructure/persistence/models/scratch.model';
import { initSplitSnapModels } from '@/modules/couples/infrastructure/persistence/models/split-snap.model';
import { initCoDrawModels } from '@/modules/couples/infrastructure/persistence/models/codraw.model';
import { initWishlistModels } from '@/modules/couples/infrastructure/persistence/models/wishlist.model';
import { initMemoryMapModels } from '@/modules/couples/infrastructure/persistence/models/memory-map.model';
import { initChatModels } from '@/modules/couples/infrastructure/persistence/models/chat.model';
import { initSpotifyModels } from '@/modules/spotify/infrastructure/persistence/models/spotify-connection.model';
import { initVinylModels } from '@/modules/vinyl/infrastructure/persistence/models/vinyl.model';
import { initNotificationModels } from '@/modules/notifications/infrastructure/persistence/push-device.model';

let initialized = false;

export function initializeModels(sequelize: Sequelize): void {
  if (initialized) {
    return;
  }
  initRoleModels(sequelize);
  initUserModel(sequelize);
  initAuthModels(sequelize);
  initCoupleModels(sequelize);
  initLocationModel(sequelize);
  initBatteryModel(sequelize);
  initDecisionModels(sequelize);
  initCapsuleModels(sequelize);
  initMomentModels(sequelize);
  initWatchPartyModels(sequelize);
  initTriviaModels(sequelize);
  initTelepathyModels(sequelize);
  initScratchModels(sequelize);
  initSplitSnapModels(sequelize);
  initCoDrawModels(sequelize);
  initWishlistModels(sequelize);
  initMemoryMapModels(sequelize);
  initChatModels(sequelize);
  initSpotifyModels(sequelize);
  initVinylModels(sequelize);
  initNotificationModels(sequelize);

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
