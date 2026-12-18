import { DataTypes, type QueryInterface } from 'sequelize';
import type { MigrationFn } from 'umzug';

/**
 * Chat messages can carry one attachment: a photo or a voice note uploaded
 * through the media-ticket flow. The text body becomes the caption (empty
 * when there is none); `media_type` says which kind of attachment it is and
 * voice notes keep their duration for the player UI.
 */
export const up: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.addColumn('chat_messages', 'media_key', {
    type: DataTypes.STRING(512),
    allowNull: true,
  });
  await queryInterface.addColumn('chat_messages', 'media_type', {
    type: DataTypes.STRING(16),
    allowNull: true,
  });
  await queryInterface.addColumn('chat_messages', 'voice_duration_ms', {
    type: DataTypes.INTEGER,
    allowNull: true,
  });
};

export const down: MigrationFn<QueryInterface> = async ({ context: queryInterface }) => {
  await queryInterface.removeColumn('chat_messages', 'voice_duration_ms');
  await queryInterface.removeColumn('chat_messages', 'media_type');
  await queryInterface.removeColumn('chat_messages', 'media_key');
};
