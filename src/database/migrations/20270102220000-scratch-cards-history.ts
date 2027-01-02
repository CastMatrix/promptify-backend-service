import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Scratch-off card kinds, daily/occasion metadata, and an append-only
 * history of revealed surprises. Hidden text never leaves the live
 * session until reveal; history stores only revealed cards.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('scratch_sessions', 'card_type', {
    type: DataTypes.STRING(24),
    allowNull: false,
    defaultValue: 'shared_random',
  });
  await queryInterface.addColumn('scratch_sessions', 'recipient_user_id', {
    type: DataTypes.UUID,
    allowNull: true,
  });
  await queryInterface.addColumn('scratch_sessions', 'occasion', {
    type: DataTypes.STRING(24),
    allowNull: true,
  });
  await queryInterface.addColumn('scratch_sessions', 'daily_key', {
    type: DataTypes.STRING(10),
    allowNull: true,
  });
  await queryInterface.addColumn('scratch_sessions', 'last_daily_key', {
    type: DataTypes.STRING(10),
    allowNull: true,
  });

  await queryInterface.createTable('scratch_reveals', {
    id: { type: DataTypes.UUID, primaryKey: true, allowNull: false },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    surprise_text: { type: DataTypes.STRING(240), allowNull: false },
    surprise_category: { type: DataTypes.STRING(48), allowNull: false, defaultValue: '' },
    card_type: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'shared_random' },
    occasion: { type: DataTypes.STRING(24), allowNull: true },
    foil_theme: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'gold' },
    dealt_by_user_id: { type: DataTypes.UUID, allowNull: true },
    revealed_by_user_id: { type: DataTypes.UUID, allowNull: true },
    creator_scratch_percent: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    invited_scratch_percent: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    revealed_at: { type: DataTypes.DATE, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('scratch_reveals', ['home_id', 'revealed_at']);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('scratch_reveals');
  await queryInterface.removeColumn('scratch_sessions', 'last_daily_key');
  await queryInterface.removeColumn('scratch_sessions', 'daily_key');
  await queryInterface.removeColumn('scratch_sessions', 'occasion');
  await queryInterface.removeColumn('scratch_sessions', 'recipient_user_id');
  await queryInterface.removeColumn('scratch_sessions', 'card_type');
};
