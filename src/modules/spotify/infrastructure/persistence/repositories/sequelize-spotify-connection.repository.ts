import { UniqueConstraintError } from 'sequelize';
import { ConflictError } from '@/shared/errors/app-error';
import type {
  SpotifyConnection,
  SpotifyConnectionRepository,
} from '@/modules/spotify/domain/spotify-connection';
import { SpotifyConnectionModel } from '@/modules/spotify/infrastructure/persistence/models/spotify-connection.model';

function toRecord(model: SpotifyConnectionModel): SpotifyConnection {
  return {
    id: model.id,
    userId: model.userId,
    spotifyUserId: model.spotifyUserId,
    displayName: model.displayName,
    accessToken: model.accessToken,
    refreshToken: model.refreshToken,
    expiresAt: model.expiresAt,
    scope: model.scope,
  };
}

/**
 * Reconnecting updates the existing row for that user.
 * spotify_user_id is unique, so the same Spotify account cannot be linked
 * to two Promptify users.
 */
export class SequelizeSpotifyConnectionRepository implements SpotifyConnectionRepository {
  async findByUserId(userId: string): Promise<SpotifyConnection | null> {
    const model = await SpotifyConnectionModel.findOne({ where: { userId } });
    return model ? toRecord(model) : null;
  }

  async save(connection: SpotifyConnection): Promise<void> {
    try {
      const existing = await SpotifyConnectionModel.findOne({
        where: { userId: connection.userId },
      });
      if (existing) {
        await existing.update({
          spotifyUserId: connection.spotifyUserId,
          displayName: connection.displayName,
          accessToken: connection.accessToken,
          refreshToken: connection.refreshToken,
          expiresAt: connection.expiresAt,
          scope: connection.scope,
        });
        return;
      }
      await SpotifyConnectionModel.create({ ...connection });
    } catch (error) {
      if (error instanceof UniqueConstraintError) {
        throw new ConflictError('This Spotify account is already linked to another user', null, {
          cause: error,
        });
      }
      throw error;
    }
  }

  async deleteByUserId(userId: string): Promise<boolean> {
    const removed = await SpotifyConnectionModel.destroy({ where: { userId } });
    return removed > 0;
  }
}
