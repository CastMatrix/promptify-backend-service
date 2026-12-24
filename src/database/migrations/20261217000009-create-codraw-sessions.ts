import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Co-draw: one shared canvas per home. Finished strokes are stored as JSON
 * so both partners reopen the same board. Live in-progress points travel
 * over the socket and are not persisted. Session rows die with the home.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('codraw_sessions', {
    home_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    strokes: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    revision: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('codraw_sessions');
};
