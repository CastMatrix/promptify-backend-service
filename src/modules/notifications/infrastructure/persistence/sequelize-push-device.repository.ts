import { Op, type Sequelize } from 'sequelize';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import { unwrapTransaction } from '@/shared/infrastructure/database/transaction';
import type { PushDevice, PushDeviceRepository } from '@/modules/notifications/domain/push-device';
import { PushDeviceModel } from '@/modules/notifications/infrastructure/persistence/push-device.model';

export class SequelizePushDeviceRepository implements PushDeviceRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async upsert(device: PushDevice, ctx?: PersistenceContext): Promise<void> {
    await this.sequelize.query(
      `INSERT INTO push_devices (id, user_id, token, platform, created_at, updated_at)
       VALUES (:id, :userId, :token, :platform, :now, :now)
       ON CONFLICT (token) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         platform = EXCLUDED.platform,
         updated_at = EXCLUDED.updated_at`,
      {
        replacements: {
          id: device.id,
          userId: device.userId,
          token: device.token,
          platform: device.platform,
          now: device.updatedAt,
        },
        transaction: unwrapTransaction(ctx),
      },
    );
  }

  async remove(userId: string, token: string, ctx?: PersistenceContext): Promise<void> {
    await PushDeviceModel.destroy({
      where: { userId, token },
      transaction: unwrapTransaction(ctx),
    });
  }

  async removeTokens(tokens: readonly string[], ctx?: PersistenceContext): Promise<void> {
    if (tokens.length === 0) {
      return;
    }
    await PushDeviceModel.destroy({
      where: { token: { [Op.in]: [...tokens] } },
      transaction: unwrapTransaction(ctx),
    });
  }

  async tokensFor(userId: string, ctx?: PersistenceContext): Promise<string[]> {
    const rows = await PushDeviceModel.findAll({
      attributes: ['token'],
      where: { userId },
      order: [['updatedAt', 'DESC']],
      limit: 10,
      transaction: unwrapTransaction(ctx),
    });
    return rows.map((row) => row.token);
  }
}
