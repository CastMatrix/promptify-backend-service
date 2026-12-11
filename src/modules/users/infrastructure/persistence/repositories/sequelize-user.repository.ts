import {
  Op,
  QueryTypes,
  UniqueConstraintError,
  col,
  fn,
  where,
  type Sequelize,
  type Transaction,
} from 'sequelize';
import { DomainException } from '@/shared/domain/domain-exception';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { toPaginationMeta, type Paginated } from '@/shared/application/services/pagination';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import { escapeLike } from '@/shared/utils/strings';
import type { User } from '@/modules/users/domain/entities/user';
import type {
  ListUsersCriteria,
  UserRepository,
} from '@/modules/users/domain/repositories/user-repository';
import { UserMapper } from '@/modules/users/infrastructure/persistence/mappers/user.mapper';
import { UserModel } from '@/modules/users/infrastructure/persistence/models/user.model';

const SORT_COLUMNS: Record<ListUsersCriteria['sortBy'], string> = {
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  name: 'name',
  email: 'email',
};

export class SequelizeUserRepository implements UserRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async findById(id: string, ctx?: PersistenceContext): Promise<User | null> {
    const transaction = unwrapTransaction(ctx);
    const row = await UserModel.findByPk(id, { transaction });
    if (!row) {
      return null;
    }
    const roles = await this.roleNamesFor(row.id, transaction);
    return UserMapper.toDomain(row, roles);
  }

  async findByEmail(
    email: string,
    ctx?: PersistenceContext,
    options?: { lock?: boolean },
  ): Promise<User | null> {
    const transaction = unwrapTransaction(ctx);
    const normalized = email.trim().toLowerCase();
    const row = await UserModel.findOne({
      where: where(fn('lower', col('email')), normalized),
      transaction,
      lock: options?.lock && transaction ? transaction.LOCK.UPDATE : undefined,
    });
    if (!row) {
      return null;
    }
    const roles = await this.roleNamesFor(row.id, transaction);
    return UserMapper.toDomain(row, roles);
  }

  async list(criteria: ListUsersCriteria, ctx?: PersistenceContext): Promise<Paginated<User>> {
    const transaction = unwrapTransaction(ctx);
    const sortColumn = SORT_COLUMNS[criteria.sortBy];
    const filters: Record<string, unknown>[] = [];
    if (criteria.status) {
      filters.push({ status: criteria.status });
    }
    if (criteria.search) {
      const term = `%${escapeLike(criteria.search)}%`;
      filters.push({
        [Op.or]: [{ name: { [Op.iLike]: term } }, { email: { [Op.iLike]: term } }],
      });
    }

    const result = await UserModel.findAndCountAll({
      where: filters.length > 0 ? { [Op.and]: filters } : undefined,
      order: [[sortColumn, criteria.sortOrder]],
      limit: criteria.limit,
      offset: (criteria.page - 1) * criteria.limit,
      transaction,
    });

    const roleMap = await this.roleNamesForMany(
      result.rows.map((row) => row.id),
      transaction,
    );

    return {
      items: result.rows.map((row) => UserMapper.toDomain(row, roleMap.get(row.id) ?? [])),
      pagination: toPaginationMeta(criteria.page, criteria.limit, result.count),
    };
  }

  async save(user: User, ctx?: PersistenceContext): Promise<void> {
    const transaction = unwrapTransaction(ctx);
    const existing = await UserModel.findByPk(user.id, { transaction, paranoid: false });
    const values = {
      id: user.id,
      email: user.emailAddress,
      name: user.displayName,
      locale: user.locale,
      avatarKey: user.avatarKey,
      passwordHash: user.password,
      status: user.accountStatus,
      lastLoginAt: user.lastLogin,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    try {
      if (!existing) {
        await UserModel.create(values, { transaction });
        return;
      }
      existing.set({
        email: values.email,
        name: values.name,
        locale: values.locale,
        avatarKey: values.avatarKey,
        passwordHash: values.passwordHash,
        status: values.status,
        lastLoginAt: values.lastLoginAt,
        updatedAt: values.updatedAt,
      });
      await existing.save({ transaction });
      if (user.deleted && !existing.deletedAt) {
        await existing.destroy({ transaction });
      }
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new DomainException(
          'EMAIL_ALREADY_EXISTS',
          'An account with this email already exists',
          {
            cause: error,
          },
        );
      }
      throw error;
    }
  }

  private async roleNamesFor(userId: string, transaction?: Transaction): Promise<string[]> {
    const map = await this.roleNamesForMany([userId], transaction);
    return map.get(userId) ?? [];
  }

  private async roleNamesForMany(
    userIds: string[],
    transaction?: Transaction,
  ): Promise<Map<string, string[]>> {
    const grouped = new Map<string, string[]>();
    if (userIds.length === 0) {
      return grouped;
    }
    const rows = await this.sequelize.query<{ user_id: string; name: string }>(
      `SELECT ur.user_id, r.name
       FROM user_roles ur
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id IN (:userIds)`,
      {
        replacements: { userIds },
        type: QueryTypes.SELECT,
        transaction,
      },
    );
    for (const row of rows) {
      const current = grouped.get(row.user_id) ?? [];
      current.push(row.name);
      grouped.set(row.user_id, current);
    }
    return grouped;
  }
}
