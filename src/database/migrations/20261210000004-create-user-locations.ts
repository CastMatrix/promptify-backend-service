import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Latest shared location per user — one row each, replaced on every accepted
 * update. A complete location history is deliberately not retained; deleting
 * the row is how a partner stops sharing.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('user_locations', {
    user_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
    },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    latitude: { type: DataTypes.DOUBLE, allowNull: false },
    longitude: { type: DataTypes.DOUBLE, allowNull: false },
    accuracy_m: { type: DataTypes.DOUBLE, allowNull: true },
    city_name: { type: DataTypes.STRING(200), allowNull: true },
    geocode_latitude: { type: DataTypes.DOUBLE, allowNull: true },
    geocode_longitude: { type: DataTypes.DOUBLE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('user_locations', ['home_id']);
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('user_locations');
};
