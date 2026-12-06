import { randomUUID } from 'node:crypto';
import { hash, Algorithm } from '@node-rs/argon2';
import type { Sequelize } from 'sequelize';
import { QueryTypes } from 'sequelize';
import type { AppConfig } from '@/config/env';
import { SYSTEM_ROLE_IDS } from '@/shared/constants/auth';
import { passwordPolicyViolation } from '@/modules/auth/domain/services/password-policy';

export async function seedAdminUser(sequelize: Sequelize, config: AppConfig): Promise<void> {
  if (!config.adminSeed.email || !config.adminSeed.password) {
    console.info(
      'Skipping admin user seed. Set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD to create one.',
    );
    return;
  }

  const violation = passwordPolicyViolation(config.adminSeed.password);
  if (violation) {
    throw new Error(`ADMIN_SEED_PASSWORD is not acceptable: ${violation}`);
  }

  const existing = await sequelize.query<{ id: string }>(
    `SELECT id FROM users WHERE lower(email) = :email AND deleted_at IS NULL LIMIT 1`,
    { replacements: { email: config.adminSeed.email }, type: QueryTypes.SELECT },
  );
  if (existing.length > 0) {
    console.info('Admin seed skipped because the email already exists.');
    return;
  }

  const passwordHash = await hash(config.adminSeed.password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: config.argon2.memoryCost,
    timeCost: config.argon2.timeCost,
    parallelism: config.argon2.parallelism,
  });
  const userId = randomUUID();
  const now = new Date();
  await sequelize.transaction(async (transaction) => {
    await sequelize.query(
      `INSERT INTO users (id, email, name, password_hash, status, created_at, updated_at)
       VALUES (:id, :email, 'Administrator', :passwordHash, 'active', :now, :now)`,
      {
        replacements: { id: userId, email: config.adminSeed.email, passwordHash, now },
        transaction,
      },
    );
    await sequelize.query(
      `INSERT INTO user_roles (user_id, role_id, created_at)
       VALUES (:userId, :roleId, :now)`,
      { replacements: { userId, roleId: SYSTEM_ROLE_IDS.admin, now }, transaction },
    );
  });
  console.info('Administrator account created.');
}
