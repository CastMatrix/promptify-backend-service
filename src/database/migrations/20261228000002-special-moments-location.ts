import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Adds optional GPS coordinates, capture timestamp and location source to
 * special moments so moments with a location appear as pins on Memory Map.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('special_moments', 'latitude', {
    type: DataTypes.DOUBLE,
    allowNull: true,
  });
  await queryInterface.addColumn('special_moments', 'longitude', {
    type: DataTypes.DOUBLE,
    allowNull: true,
  });
  await queryInterface.addColumn('special_moments', 'captured_at', {
    type: DataTypes.DATE,
    allowNull: true,
  });
  await queryInterface.addColumn('special_moments', 'location_source', {
    type: DataTypes.STRING(32),
    allowNull: true,
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('special_moments', 'location_source');
  await queryInterface.removeColumn('special_moments', 'captured_at');
  await queryInterface.removeColumn('special_moments', 'longitude');
  await queryInterface.removeColumn('special_moments', 'latitude');
};
