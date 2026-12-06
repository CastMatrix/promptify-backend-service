import { QueryTypes, type Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type {
  AccessProfile,
  RoleRecord,
  RoleRepository,
} from '@/modules/roles/domain/repositories/role-repository';
import {
  PermissionModel,
  RoleModel,
  UserRoleModel,
} from '@/modules/roles/infrastructure/persistence/models/role.model';

export class SequelizeRoleRepository implements RoleRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async findByName(name: string, ctx?: PersistenceContext): Promise<RoleRecord | null> {
    const transaction = unwrapTransaction(ctx);
    const role = await RoleModel.findOne({ where: { name }, transaction });
    if (!role) {
      return null;
    }
    const permissions = await this.listPermissionNames(role.id, ctx);
    return this.toRecord(role, permissions);
  }

  async list(ctx?: PersistenceContext): Promise<RoleRecord[]> {
    const transaction = unwrapTransaction(ctx);
    const roles = await RoleModel.findAll({ order: [['name', 'ASC']], transaction });
    const permissions = await this.sequelize.query<{ role_id: string; name: string }>(
      `SELECT rp.role_id, p.name
       FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id`,
      { type: QueryTypes.SELECT, transaction },
    );
    const byRole = new Map<string, string[]>();
    for (const row of permissions) {
      const current = byRole.get(row.role_id) ?? [];
      current.push(row.name);
      byRole.set(row.role_id, current);
    }
    return roles.map((role) => this.toRecord(role, byRole.get(role.id) ?? []));
  }

  async listPermissions(
    ctx?: PersistenceContext,
  ): Promise<Array<{ id: string; name: string; description: string }>> {
    const rows = await PermissionModel.findAll({
      order: [['name', 'ASC']],
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => ({ id: row.id, name: row.name, description: row.description }));
  }

  async getAccessProfile(userId: string, ctx?: PersistenceContext): Promise<AccessProfile> {
    const rows = await this.sequelize.query<{ role_name: string; permission_name: string | null }>(
      `SELECT r.name AS role_name, p.name AS permission_name
       FROM user_roles ur
       INNER JOIN roles r ON r.id = ur.role_id
       LEFT JOIN role_permissions rp ON rp.role_id = r.id
       LEFT JOIN permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = :userId`,
      {
        replacements: { userId },
        type: QueryTypes.SELECT,
        transaction: unwrapTransaction(ctx),
      },
    );
    const roles = [...new Set(rows.map((row) => row.role_name))];
    const permissions = [
      ...new Set(rows.flatMap((row) => (row.permission_name ? [row.permission_name] : []))),
    ];
    return { roles, permissions };
  }

  async listPermissionNames(roleId: string, ctx?: PersistenceContext): Promise<string[]> {
    const rows = await this.sequelize.query<{ name: string }>(
      `SELECT p.name
       FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = :roleId`,
      {
        replacements: { roleId },
        type: QueryTypes.SELECT,
        transaction: unwrapTransaction(ctx),
      },
    );
    return rows.map((row) => row.name);
  }

  async assign(userId: string, roleId: string, ctx?: PersistenceContext): Promise<void> {
    await UserRoleModel.findOrCreate({
      where: { userId, roleId },
      defaults: { userId, roleId },
      transaction: unwrapTransaction(ctx),
    });
  }

  async remove(userId: string, roleId: string, ctx?: PersistenceContext): Promise<boolean> {
    const deleted = await UserRoleModel.destroy({
      where: { userId, roleId },
      transaction: unwrapTransaction(ctx),
    });
    return deleted > 0;
  }

  async countUsersWithRoleName(roleName: string, ctx?: PersistenceContext): Promise<number> {
    const rows = await this.sequelize.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM user_roles ur
       INNER JOIN roles r ON r.id = ur.role_id
       INNER JOIN users u ON u.id = ur.user_id
       WHERE r.name = :roleName
         AND u.deleted_at IS NULL`,
      {
        replacements: { roleName },
        type: QueryTypes.SELECT,
        transaction: unwrapTransaction(ctx),
      },
    );
    return Number(rows[0]?.count ?? 0);
  }

  private toRecord(role: RoleModel, permissions: string[]): RoleRecord {
    return {
      id: role.id,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      permissions,
    };
  }
}
