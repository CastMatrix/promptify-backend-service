import { DataTypes, Model, type Sequelize } from 'sequelize';

export class MapMemoryModel extends Model {
  declare id: string;
  declare homeId: string;
  declare createdBy: string;
  declare title: string;
  declare description: string | null;
  declare visibility: string;
  declare memoryDate: string;
  declare capturedAt: Date | null;
  declare latitude: number | null;
  declare longitude: number | null;
  declare altitude: number | null;
  declare placeName: string | null;
  declare formattedAddress: string | null;
  declare city: string | null;
  declare region: string | null;
  declare country: string | null;
  declare locationSource: string | null;
  declare collection: string | null;
  declare vaultMemoryId: string | null;
  declare voiceMediaKey: string | null;
  declare voiceDurationMs: number | null;
  declare deletedAt: Date | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class MapMemoryMediaModel extends Model {
  declare id: string;
  declare memoryId: string;
  declare mediaKey: string;
  declare mediaType: string;
  declare capturedAt: Date | null;
  declare latitude: number | null;
  declare longitude: number | null;
  declare metadataAvailable: boolean;
  declare displayOrder: number;
  declare uploadedBy: string;
  declare createdAt: Date;
}

export class MapJourneyModel extends Model {
  declare id: string;
  declare homeId: string;
  declare createdBy: string;
  declare title: string;
  declare description: string | null;
  declare createdAt: Date;
  declare updatedAt: Date;
}

export class MapJourneyStopModel extends Model {
  declare id: string;
  declare journeyId: string;
  declare memoryId: string;
  declare displayOrder: number;
}

export class MapMemoryPrefsModel extends Model {
  declare userId: string;
  declare nearbyReminders: boolean;
  declare updatedAt: Date;
}

export function initMemoryMapModels(sequelize: Sequelize): void {
  MapMemoryModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      createdBy: { type: DataTypes.UUID, allowNull: false, field: 'created_by' },
      title: { type: DataTypes.STRING(80), allowNull: false },
      description: { type: DataTypes.STRING(500), allowNull: true },
      visibility: { type: DataTypes.STRING(16), allowNull: false },
      memoryDate: { type: DataTypes.DATEONLY, allowNull: false, field: 'memory_date' },
      capturedAt: { type: DataTypes.DATE, allowNull: true, field: 'captured_at' },
      latitude: { type: DataTypes.DOUBLE, allowNull: true },
      longitude: { type: DataTypes.DOUBLE, allowNull: true },
      altitude: { type: DataTypes.DOUBLE, allowNull: true },
      placeName: { type: DataTypes.STRING(120), allowNull: true, field: 'place_name' },
      formattedAddress: { type: DataTypes.STRING(240), allowNull: true, field: 'formatted_address' },
      city: { type: DataTypes.STRING(80), allowNull: true },
      region: { type: DataTypes.STRING(80), allowNull: true },
      country: { type: DataTypes.STRING(80), allowNull: true },
      locationSource: { type: DataTypes.STRING(24), allowNull: true, field: 'location_source' },
      collection: { type: DataTypes.STRING(80), allowNull: true },
      vaultMemoryId: { type: DataTypes.UUID, allowNull: true, field: 'vault_memory_id' },
      voiceMediaKey: { type: DataTypes.STRING(512), allowNull: true, field: 'voice_media_key' },
      voiceDurationMs: { type: DataTypes.INTEGER, allowNull: true, field: 'voice_duration_ms' },
      deletedAt: { type: DataTypes.DATE, allowNull: true, field: 'deleted_at' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'map_memories', modelName: 'MapMemory', underscored: true },
  );
  MapMemoryMediaModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      memoryId: { type: DataTypes.UUID, allowNull: false, field: 'memory_id' },
      mediaKey: { type: DataTypes.STRING(512), allowNull: false, field: 'media_key' },
      mediaType: { type: DataTypes.STRING(16), allowNull: false, field: 'media_type' },
      capturedAt: { type: DataTypes.DATE, allowNull: true, field: 'captured_at' },
      latitude: { type: DataTypes.DOUBLE, allowNull: true },
      longitude: { type: DataTypes.DOUBLE, allowNull: true },
      metadataAvailable: { type: DataTypes.BOOLEAN, allowNull: false, field: 'metadata_available' },
      displayOrder: { type: DataTypes.INTEGER, allowNull: false, field: 'display_order' },
      uploadedBy: { type: DataTypes.UUID, allowNull: false, field: 'uploaded_by' },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
    },
    {
      sequelize,
      tableName: 'map_memory_media',
      modelName: 'MapMemoryMedia',
      underscored: true,
      updatedAt: false,
    },
  );
  MapJourneyModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      homeId: { type: DataTypes.UUID, allowNull: false, field: 'home_id' },
      createdBy: { type: DataTypes.UUID, allowNull: false, field: 'created_by' },
      title: { type: DataTypes.STRING(80), allowNull: false },
      description: { type: DataTypes.STRING(500), allowNull: true },
      createdAt: { type: DataTypes.DATE, allowNull: false, field: 'created_at' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    { sequelize, tableName: 'map_journeys', modelName: 'MapJourney', underscored: true },
  );
  MapJourneyStopModel.init(
    {
      id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4, allowNull: false },
      journeyId: { type: DataTypes.UUID, allowNull: false, field: 'journey_id' },
      memoryId: { type: DataTypes.UUID, allowNull: false, field: 'memory_id' },
      displayOrder: { type: DataTypes.INTEGER, allowNull: false, field: 'display_order' },
    },
    {
      sequelize,
      tableName: 'map_journey_stops',
      modelName: 'MapJourneyStop',
      underscored: true,
      timestamps: false,
    },
  );
  MapMemoryPrefsModel.init(
    {
      userId: { type: DataTypes.UUID, primaryKey: true, field: 'user_id' },
      nearbyReminders: { type: DataTypes.BOOLEAN, allowNull: false, field: 'nearby_reminders' },
      updatedAt: { type: DataTypes.DATE, allowNull: false, field: 'updated_at' },
    },
    {
      sequelize,
      tableName: 'map_memory_prefs',
      modelName: 'MapMemoryPrefs',
      underscored: true,
      createdAt: false,
    },
  );
}
