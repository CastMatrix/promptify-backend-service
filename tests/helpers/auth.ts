import request from 'supertest';
import type { Express } from 'express';

export const TEST_PASSWORD = 'Sup3r-Secret!';

export async function registerUser(app: Express, email: string, name = 'Test User') {
  return request(app).post('/api/v1/auth/register').send({
    name,
    email,
    password: TEST_PASSWORD,
  });
}
