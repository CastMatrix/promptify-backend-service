import request from 'supertest';
import type { Express } from 'express';
import type { AppContainer } from '@/app/container';
import { seedRbac } from '@/database/seed-data/rbac';
import { getTestApp, promoteToAdmin, resetDatabase } from '../helpers/test-app';
import { registerUser, TEST_PASSWORD } from '../helpers/auth';

async function tokenFor(app: Express, email: string): Promise<{ token: string; id: string }> {
  const response = await registerUser(app, email);
  return {
    token: response.body.data.accessToken as string,
    id: response.body.data.user.id as string,
  };
}

describe('users and authorization API', () => {
  let app: Express;
  let container: AppContainer;

  beforeAll(async () => {
    ({ app, container } = await getTestApp());
  });

  beforeEach(async () => {
    await resetDatabase(container.sequelize);
    await seedRbac(container.sequelize.getQueryInterface());
  });

  it('paginates users for an administrator and lets a user read and update only their own profile', async () => {
    const admin = await tokenFor(app, 'admin@example.com');
    await promoteToAdmin(container.sequelize, admin.id);
    await tokenFor(app, 'member@example.com');

    const memberLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'member@example.com',
      password: TEST_PASSWORD,
    });
    const memberToken = memberLogin.body.data.accessToken as string;
    const memberId = memberLogin.body.data.user.id as string;

    const listDenied = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${memberToken}`);
    expect(listDenied.status).toBe(403);

    const self = await request(app)
      .get(`/api/v1/users/${memberId}`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(self.status).toBe(200);

    const other = await request(app)
      .get(`/api/v1/users/${admin.id}`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(other.status).toBe(403);

    const renamed = await request(app)
      .patch(`/api/v1/users/${memberId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Member Updated' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.name).toBe('Member Updated');

    const massAssignment = await request(app)
      .patch(`/api/v1/users/${memberId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ name: 'Hacker', role: 'admin', passwordHash: 'nope', status: 'active' });
    expect(massAssignment.status).toBe(400);

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@example.com',
      password: TEST_PASSWORD,
    });
    const adminToken = adminLogin.body.data.accessToken as string;
    const list = await request(app)
      .get('/api/v1/users')
      .query({ page: 1, limit: 1, sortBy: 'email', sortOrder: 'ASC', search: 'example.com' })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.meta.pagination.totalItems).toBe(2);
    expect(list.body.meta.pagination.totalPages).toBe(2);

    const injected = await request(app)
      .get('/api/v1/users')
      .query({ sortBy: 'email;drop table users' })
      .set('Authorization', `Bearer ${adminToken}`);
    expect(injected.status).toBe(400);

    const removed = await request(app)
      .delete(`/api/v1/users/${memberId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(removed.status).toBe(200);

    const gone = await request(app).post('/api/v1/auth/login').send({
      email: 'member@example.com',
      password: TEST_PASSWORD,
    });
    expect(gone.status).toBe(401);

    const recreated = await registerUser(app, 'member@example.com', 'Member Again');
    expect(recreated.status).toBe(201);
    expect(recreated.body.data.user.id).not.toBe(memberId);
  });

  it('prevents privilege escalation when assigning roles', async () => {
    const admin = await tokenFor(app, 'owner@example.com');
    const member = await tokenFor(app, 'staff@example.com');
    await promoteToAdmin(container.sequelize, admin.id);
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'owner@example.com',
      password: TEST_PASSWORD,
    });
    const adminToken = adminLogin.body.data.accessToken as string;

    const denied = await request(app)
      .post(`/api/v1/users/${admin.id}/roles`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ role: 'admin' });
    expect(denied.status).toBe(403);

    const assigned = await request(app)
      .post(`/api/v1/users/${member.id}/roles`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'admin' });
    expect(assigned.status).toBe(201);

    const roles = await request(app)
      .get('/api/v1/roles')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(roles.status).toBe(200);
    expect(roles.body.data.map((role: { name: string }) => role.name).sort()).toEqual([
      'admin',
      'user',
    ]);
  });
});
