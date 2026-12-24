import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Memory Map: place-based couple memories, media, journeys, and optional
 * nearby-reminder prefs. Separate from couple_memories (doodles/snaps/Q&A).
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.createTable('map_memories', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    created_by: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    visibility: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'private' },
    memory_date: { type: DataTypes.DATEONLY, allowNull: false },
    captured_at: { type: DataTypes.DATE, allowNull: true },
    latitude: { type: DataTypes.DOUBLE, allowNull: true },
    longitude: { type: DataTypes.DOUBLE, allowNull: true },
    altitude: { type: DataTypes.DOUBLE, allowNull: true },
    place_name: { type: DataTypes.STRING(120), allowNull: true },
    formatted_address: { type: DataTypes.STRING(240), allowNull: true },
    city: { type: DataTypes.STRING(80), allowNull: true },
    region: { type: DataTypes.STRING(80), allowNull: true },
    country: { type: DataTypes.STRING(80), allowNull: true },
    location_source: { type: DataTypes.STRING(24), allowNull: true },
    collection: { type: DataTypes.STRING(80), allowNull: true },
    vault_memory_id: { type: DataTypes.UUID, allowNull: true },
    voice_media_key: { type: DataTypes.STRING(512), allowNull: true },
    voice_duration_ms: { type: DataTypes.INTEGER, allowNull: true },
    deleted_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('map_memories', ['home_id', 'deleted_at']);
  await queryInterface.addIndex('map_memories', ['home_id', 'memory_date']);
  await queryInterface.addIndex('map_memories', ['home_id', 'latitude', 'longitude']);

  await queryInterface.createTable('map_memory_media', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    memory_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'map_memories', key: 'id' },
      onDelete: 'CASCADE',
    },
    media_key: { type: DataTypes.STRING(512), allowNull: false },
    media_type: { type: DataTypes.STRING(16), allowNull: false, defaultValue: 'photo' },
    captured_at: { type: DataTypes.DATE, allowNull: true },
    latitude: { type: DataTypes.DOUBLE, allowNull: true },
    longitude: { type: DataTypes.DOUBLE, allowNull: true },
    metadata_available: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    uploaded_by: { type: DataTypes.UUID, allowNull: false },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('map_memory_media', ['memory_id', 'display_order']);

  await queryInterface.createTable('map_journeys', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    home_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'homes', key: 'id' },
      onDelete: 'CASCADE',
    },
    created_by: { type: DataTypes.UUID, allowNull: false },
    title: { type: DataTypes.STRING(80), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
  await queryInterface.addIndex('map_journeys', ['home_id', 'created_at']);

  await queryInterface.createTable('map_journey_stops', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
    journey_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'map_journeys', key: 'id' },
      onDelete: 'CASCADE',
    },
    memory_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'map_memories', key: 'id' },
      onDelete: 'CASCADE',
    },
    display_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  });
  await queryInterface.addIndex('map_journey_stops', ['journey_id', 'memory_id'], { unique: true });

  await queryInterface.createTable('map_memory_prefs', {
    user_id: {
      type: DataTypes.UUID,
      primaryKey: true,
      allowNull: false,
      references: { model: 'users', key: 'id' },
      onDelete: 'CASCADE',
    },
    nearby_reminders: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.dropTable('map_memory_prefs');
  await queryInterface.dropTable('map_journey_stops');
  await queryInterface.dropTable('map_journeys');
  await queryInterface.dropTable('map_memory_media');
  await queryInterface.dropTable('map_memories');
};
