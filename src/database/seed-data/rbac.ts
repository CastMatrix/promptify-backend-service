import type { QueryInterface } from 'sequelize';
import {
  ALL_PERMISSIONS,
  SYSTEM_PERMISSION_IDS,
  SYSTEM_ROLE_IDS,
  type PermissionName,
} from '@/shared/constants/auth';

const PERMISSION_DESCRIPTIONS: Record<PermissionName, string> = {
  'users:read': 'View user accounts',
  'users:create': 'Create user accounts',
  'users:update': 'Update user accounts',
  'users:delete': 'Delete user accounts',
  'roles:manage': 'Assign and remove roles',
};

export async function seedRbac(queryInterface: QueryInterface): Promise<void> {
  const now = new Date();
  await queryInterface.sequelize.query(
    `INSERT INTO roles (id, name, description, is_system, created_at, updated_at)
     VALUES
       (:userRoleId, 'user', 'Default role assigned at registration', true, :now, :now),
       (:adminRoleId, 'admin', 'Administrator role', true, :now, :now)
     ON CONFLICT (name) DO NOTHING`,
    { replacements: { userRoleId: SYSTEM_ROLE_IDS.user, adminRoleId: SYSTEM_ROLE_IDS.admin, now } },
  );

  for (const name of ALL_PERMISSIONS) {
    await queryInterface.sequelize.query(
      `INSERT INTO permissions (id, name, description, created_at, updated_at)
       VALUES (:id, :name, :description, :now, :now)
       ON CONFLICT (name) DO NOTHING`,
      {
        replacements: {
          id: SYSTEM_PERMISSION_IDS[name],
          name,
          description: PERMISSION_DESCRIPTIONS[name],
          now,
        },
      },
    );
    await queryInterface.sequelize.query(
      `INSERT INTO role_permissions (role_id, permission_id, created_at)
       VALUES (:roleId, :permissionId, :now)
       ON CONFLICT (role_id, permission_id) DO NOTHING`,
      {
        replacements: {
          roleId: SYSTEM_ROLE_IDS.admin,
          permissionId: SYSTEM_PERMISSION_IDS[name],
          now,
        },
      },
    );
  }
}
