import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import { QueryTypes, type Sequelize } from 'sequelize';
import { ensureTestServices } from './ensure-services';
import { loadEnv } from '@/config/env';
import { createLogger } from '@/config/logger';
import { createApp } from '@/app/app';
import { createContainer, type AppContainer } from '@/app/container';
import { AuthenticationError } from '@/shared/errors/app-error';
import type {
  GoogleIdentity,
  GoogleOAuthClient,
} from '@/modules/auth/application/interfaces/google-oauth-client';
import { SYSTEM_ROLE_IDS } from '@/shared/constants/auth';

class FakeGoogleOAuth implements GoogleOAuthClient {
  buildAuthorizationUrl(state: string): string {
    return `https://accounts.google.com/o/oauth2/v2/auth?state=${encodeURIComponent(state)}`;
  }

  async exchangeCode(code: string): Promise<GoogleIdentity> {
    if (code === 'valid-code') {
      return {
        providerUserId: 'google-user-1',
        email: 'oauth-user@example.com',
        emailVerified: true,
        name: 'OAuth User',
      };
    }
    if (code === 'unverified-code') {
      return {
        providerUserId: 'google-user-2',
        email: 'unverified@example.com',
        emailVerified: false,
        name: 'Unverified User',
      };
    }
    throw new AuthenticationError('Google authentication failed');
  }
}

let startup: Promise<{ app: Express; container: AppContainer }> | null = null;

export async function getTestApp(): Promise<{ app: Express; container: AppContainer }> {
  if (!startup) {
    startup = (async () => {
      process.env.RATE_LIMIT_PREFIX = `rl:${randomUUID()}:`;
      await ensureTestServices();
      execSync('npx tsx src/database/migrate.ts', { stdio: 'inherit', env: process.env });
      execSync('npx tsx src/database/seed.ts', { stdio: 'inherit', env: process.env });
      const config = loadEnv();
      const logger = createLogger({ ...config, logLevel: 'silent', isDevelopment: false });
      const container = await createContainer(config, logger, {
        googleOAuth: new FakeGoogleOAuth(),
      });
      return { app: createApp(container), container };
    })();
  }
  return startup;
}

export async function closeTestApp(): Promise<void> {
  if (!startup) {
    return;
  }
  const { container } = await startup;
  startup = null;
  await container.close();
}

export async function resetDatabase(sequelize: Sequelize): Promise<void> {
  await sequelize.query(`
    TRUNCATE TABLE
      vinyl_playback_sessions,
      vinyl_tracks,
      vinyl_records,
      push_devices,
      spotify_connections,
      daily_answers,
      couple_memories,
      couple_milestones,
      daily_questions,
      homes,
      refresh_tokens,
      oauth_accounts,
      sessions,
      user_roles,
      role_permissions,
      users,
      permissions,
      roles
    RESTART IDENTITY CASCADE
  `);
}

export async function promoteToAdmin(sequelize: Sequelize, userId: string): Promise<void> {
  await sequelize.query(
    `INSERT INTO user_roles (user_id, role_id, created_at)
     VALUES (:userId, :roleId, NOW())
     ON CONFLICT DO NOTHING`,
    { replacements: { userId, roleId: SYSTEM_ROLE_IDS.admin } },
  );
}

export async function setUserStatus(
  sequelize: Sequelize,
  email: string,
  status: string,
): Promise<void> {
  await sequelize.query(`UPDATE users SET status = :status WHERE email = :email`, {
    replacements: { email, status },
    type: QueryTypes.UPDATE,
  });
}
