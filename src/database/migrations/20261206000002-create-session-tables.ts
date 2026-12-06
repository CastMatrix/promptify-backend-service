import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('sessions', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
    revoked_reason: { type: DataTypes.STRING(50), allowNull: true },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    user_agent: { type: DataTypes.STRING(512), allowNull: true },
    ip_address: { type: DataTypes.STRING(64), allowNull: true },
    last_used_at: { type: DataTypes.DATE, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.addIndex('sessions', ['user_id'], { name: 'sessions_user_id_idx' });
  await queryInterface.addIndex('sessions', ['expires_at'], { name: 'sessions_expires_at_idx' });

  await queryInterface.createTable('refresh_tokens', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    session_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'sessions', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    token_hash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
    replaced_by_id: { type: DataTypes.UUID, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.addConstraint('refresh_tokens', {
    fields: ['replaced_by_id'],
    type: 'foreign key',
    name: 'refresh_tokens_replaced_by_id_fkey',
    references: { table: 'refresh_tokens', field: 'id' },
    onUpdate: 'CASCADE',
    onDelete: 'SET NULL',
  });
  await queryInterface.addIndex('refresh_tokens', ['session_id'], {
    name: 'refresh_tokens_session_id_idx',
  });
  await queryInterface.addIndex('refresh_tokens', ['user_id'], {
    name: 'refresh_tokens_user_id_idx',
  });

  await queryInterface.createTable('oauth_accounts', {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onUpdate: 'CASCADE',
      onDelete: 'CASCADE',
    },
    provider: { type: DataTypes.STRING(32), allowNull: false },
    provider_user_id: { type: DataTypes.STRING(255), allowNull: false },
    email: { type: DataTypes.STRING(320), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false },
    updated_at: { type: DataTypes.DATE, allowNull: false },
  });
  await queryInterface.addIndex('oauth_accounts', ['user_id'], {
    name: 'oauth_accounts_user_id_idx',
  });
  await queryInterface.addConstraint('oauth_accounts', {
    fields: ['provider', 'provider_user_id'],
    type: 'unique',
    name: 'oauth_accounts_provider_user_unique',
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('oauth_accounts');
  await queryInterface.dropTable('refresh_tokens');
  await queryInterface.dropTable('sessions');
};
