import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Voice note attached to a snap memory: signed object key, length, and
 * waveform peaks for the chat bubble. Null when a snap has no voice note.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('couple_memories', 'voice_media_key', {
    type: DataTypes.STRING(300),
    allowNull: true,
  });
  await queryInterface.addColumn('couple_memories', 'voice_duration_ms', {
    type: DataTypes.INTEGER,
    allowNull: true,
  });
  await queryInterface.addColumn('couple_memories', 'voice_waveform', {
    type: DataTypes.JSONB,
    allowNull: true,
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('couple_memories', 'voice_waveform');
  await queryInterface.removeColumn('couple_memories', 'voice_duration_ms');
  await queryInterface.removeColumn('couple_memories', 'voice_media_key');
};
