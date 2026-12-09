import request from 'supertest';
import type { Express } from 'express';
import { seedRbac } from '@/database/seed-data/rbac';
import type { AppContainer } from '@/app/container';
import { SPOTIFY_OPERATIONS } from '@/modules/spotify/domain/catalog';
import { getTestApp, resetDatabase } from '../helpers/test-app';
import { registerUser } from '../helpers/auth';

function bearer(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

describe('Spotify Web API', () => {
  let app: Express;
  let container: AppContainer;

  beforeAll(async () => {
    const started = await getTestApp();
    app = started.app;
    container = started.container;
    await seedRbac(container.sequelize.getQueryInterface());
  });

  beforeEach(async () => {
    await resetDatabase(container.sequelize);
    await seedRbac(container.sequelize.getQueryInterface());
  });

  it('lists every mirrored operation for a signed-in user', async () => {
    const anonymous = await request(app).get('/api/v1/spotify/operations');
    expect(anonymous.status).toBe(401);

    const registered = await registerUser(app, 'spotify-list@example.com', 'Spotify List');
    const listed = await request(app)
      .get('/api/v1/spotify/operations')
      .set(bearer(registered.body.data.accessToken as string));

    expect(listed.status).toBe(200);
    const ids = (listed.body.data as Array<{ operationId: string }>).map(
      (item) => item.operationId,
    );
    expect(ids).toHaveLength(SPOTIFY_OPERATIONS.length);
    expect(ids).toEqual(expect.arrayContaining(['search', 'get-playlists-items', 'add-to-queue']));
  });

  it('keeps Spotify calls local until an account is linked and credentials exist', async () => {
    const registered = await registerUser(app, 'spotify-call@example.com', 'Spotify Call');
    const token = registered.body.data.accessToken as string;

    const connect = await request(app).post('/api/v1/spotify/connect').set(bearer(token));
    expect(connect.status).toBe(409);
    expect(connect.body.error.code).toBe('CONFLICT');
    expect(connect.body.message).toBe('Spotify is not configured');

    const album = await request(app).get('/api/v1/spotify/albums/album1').set(bearer(token));
    expect(album.status).toBe(409);
    expect(album.body.message).toBe('Spotify is not configured');

    const callback = await request(app).get('/api/v1/spotify/callback');
    expect(callback.status).toBe(409);
    expect(callback.body.message).toBe('Spotify is not configured');
  });
});
