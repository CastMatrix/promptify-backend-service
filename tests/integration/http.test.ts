import request from 'supertest';
import type { Express } from 'express';
import type { AppContainer } from '@/app/container';
import { seedRbac } from '@/database/seed-data/rbac';
import { getTestApp, resetDatabase } from '../helpers/test-app';

describe('HTTP foundation', () => {
  let app: Express;
  let container: AppContainer;

  beforeAll(async () => {
    ({ app, container } = await getTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(container.sequelize);
    await seedRbac(container.sequelize.getQueryInterface());
  });

  it('serves liveness and readiness without infrastructure secrets', async () => {
    const live = await request(app).get('/health/live');
    expect(live.status).toBe(200);
    expect(live.body.status).toBe('ok');

    const ready = await request(app).get('/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.checks).toEqual({ postgres: 'up', redis: 'up', queue: 'up' });
    expect(JSON.stringify(ready.body)).not.toContain('postgres://');
    expect(JSON.stringify(ready.body)).not.toContain('redis://');
  });

  it('returns a consistent 404 and rejects malformed JSON', async () => {
    const missing = await request(app).get('/api/v1/does-not-exist');
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({
      success: false,
      message: 'Resource not found',
      error: { code: 'NOT_FOUND', details: null },
    });
    expect(missing.body.stack).toBeUndefined();

    const malformed = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');

    const supplied = '123e4567-e89b-42d3-a456-426614174000';
    const withId = await request(app).get('/api/v1/missing').set('X-Request-Id', supplied);
    expect(withId.headers['x-request-id']).toBe(supplied);
  });

  it('requires authentication and exposes Swagger UI', async () => {
    const me = await request(app).get('/api/v1/auth/me');
    expect(me.status).toBe(401);

    const docs = await request(app).get('/api-docs/');
    expect(docs.status).toBe(200);
    expect(docs.text).toContain('swagger');
  });
});
