import request from 'supertest';
import type { Express } from 'express';
import { seedRbac } from '@/database/seed-data/rbac';
import { getTestApp, promoteToAdmin, resetDatabase, setUserStatus } from '../helpers/test-app';
import { registerUser, TEST_PASSWORD } from '../helpers/auth';
import type { AppContainer } from '@/app/container';

describe('authentication API', () => {
  let app: Express;
  let container: AppContainer;

  beforeAll(async () => {
    ({ app, container } = await getTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(container.sequelize);
    await seedRbac(container.sequelize.getQueryInterface());
  });

  it('registers, logs in, reads the current user, and sets an HTTP-only refresh cookie', async () => {
    const registered = await registerUser(app, 'ada@example.com');
    expect(registered.status).toBe(201);
    expect(registered.body.success).toBe(true);
    expect(registered.body.data.user.email).toBe('ada@example.com');
    expect(registered.body.data.user.passwordHash).toBeUndefined();
    expect(registered.body.data.accessToken).toEqual(expect.any(String));
    const cookies = registered.headers['set-cookie'];
    const cookieHeader = Array.isArray(cookies) ? cookies.join(';') : String(cookies ?? '');
    expect(cookieHeader).toMatch(/HttpOnly/i);
    expect(registered.headers['x-request-id']).toEqual(expect.any(String));

    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${registered.body.data.accessToken as string}`);
    expect(me.status).toBe(200);
    expect(me.body.data.roles).toEqual(['user']);
    expect(me.body.meta.requestId).toBe(me.headers['x-request-id']);

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'ada@example.com',
      password: TEST_PASSWORD,
    });
    expect(login.status).toBe(200);

    const wrong = await request(app).post('/api/v1/auth/login').send({
      email: 'ada@example.com',
      password: 'wrong-password',
    });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('AUTHENTICATION_ERROR');
    expect(wrong.body.stack).toBeUndefined();
  });

  it('rejects duplicate emails, weak passwords, and self-assigned admin roles', async () => {
    await registerUser(app, 'ada@example.com');
    const duplicate = await registerUser(app, 'ada@example.com');
    expect(duplicate.status).toBe(409);

    const weak = await request(app).post('/api/v1/auth/register').send({
      name: 'Ada',
      email: 'weak@example.com',
      password: 'password',
    });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');

    const escalation = await request(app).post('/api/v1/auth/register').send({
      name: 'Ada',
      email: 'admin@example.com',
      password: TEST_PASSWORD,
      role: 'admin',
    });
    expect(escalation.status).toBe(400);
  });

  it('rotates refresh tokens and revokes the family when an old token is reused', async () => {
    const registered = await registerUser(app, 'refresh@example.com');
    const first = registered.body.data.refreshToken as string;

    const rotated = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(rotated.status).toBe(200);
    const second = rotated.body.data.refreshToken as string;
    expect(second).not.toBe(first);

    const reuse = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(reuse.status).toBe(401);

    const afterReuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: second });
    expect(afterReuse.status).toBe(401);
  });

  it('logs out the current session and can log out every session', async () => {
    const first = await registerUser(app, 'logout@example.com');
    const second = await request(app).post('/api/v1/auth/login').send({
      email: 'logout@example.com',
      password: TEST_PASSWORD,
    });
    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${first.body.data.accessToken as string}`);
    expect(logout.status).toBe(200);

    const oldAccess = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${first.body.data.accessToken as string}`);
    expect(oldAccess.status).toBe(401);

    const stillActive = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${second.body.data.accessToken as string}`);
    expect(stillActive.status).toBe(200);

    const logoutAll = await request(app)
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${second.body.data.accessToken as string}`);
    expect(logoutAll.status).toBe(200);
    const afterAll = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${second.body.data.accessToken as string}`);
    expect(afterAll.status).toBe(401);
  });

  it('rate limits repeated login attempts for the same account', async () => {
    await registerUser(app, 'limit@example.com');
    const attempts = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      attempts.push(
        await request(app)
          .post('/api/v1/auth/login')
          .send({ email: 'limit@example.com', password: 'wrong-password' }),
      );
    }
    expect(attempts.map((response) => response.status)).toContain(429);
  });

  it('rejects suspended accounts', async () => {
    await registerUser(app, 'suspended@example.com');
    await setUserStatus(container.sequelize, 'suspended@example.com', 'suspended');
    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'suspended@example.com',
      password: TEST_PASSWORD,
    });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('AUTHORIZATION_ERROR');
  });

  it('completes the Google callback through the application boundary and rejects a bad state', async () => {
    const agent = request.agent(app);
    const start = await agent.get('/api/v1/auth/google').redirects(0);
    expect(start.status).toBe(302);
    const location = new URL(start.headers.location as string);
    expect(location.hostname).toBe('accounts.google.com');
    const state = location.searchParams.get('state');
    expect(state).toEqual(expect.any(String));

    const missing = await request(app)
      .get('/api/v1/auth/google/callback')
      .query({ code: 'valid-code', state: 'x'.repeat(20) });
    expect(missing.status).toBe(401);

    const callback = await agent
      .get('/api/v1/auth/google/callback')
      .query({ code: 'valid-code', state });
    expect(callback.status).toBe(200);
    expect(callback.body.data.user.email).toBe('oauth-user@example.com');

    const unverified = await agent.get('/api/v1/auth/google').redirects(0);
    const unverifiedState = new URL(unverified.headers.location as string).searchParams.get(
      'state',
    );
    const rejected = await agent.get('/api/v1/auth/google/callback').query({
      code: 'unverified-code',
      state: unverifiedState,
    });
    expect(rejected.status).toBe(401);
  });

  it('processes a welcome email job', async () => {
    const registered = await registerUser(app, 'mail@example.com');
    const userId = registered.body.data.user.id as string;
    const jobId = `welcome-email-${userId}`;
    const started = Date.now();
    let state = 'unknown';
    while (Date.now() - started < 8_000) {
      const job = await container.emailQueue.queue.getJob(jobId);
      state = (await job?.getState()) ?? 'missing';
      if (state === 'completed' || state === 'failed') {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(state).toBe('completed');
  });

  it('uses an admin account for later authorization checks', async () => {
    const registered = await registerUser(app, 'root@example.com');
    await promoteToAdmin(container.sequelize, registered.body.data.user.id as string);
    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${registered.body.data.accessToken as string}`);
    expect(me.body.data.roles).toEqual(expect.arrayContaining(['user', 'admin']));
    expect(me.body.data.permissions).toEqual(
      expect.arrayContaining(['users:read', 'roles:manage']),
    );
  });
});
