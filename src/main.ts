import dotenv from 'dotenv';
import { preferIpv4 } from '@/config/network';
import { loadEnv } from '@/config/env';
import { createLogger } from '@/config/logger';
import { createContainer } from '@/app/container';
import { createApp } from '@/app/app';
import { startServer } from '@/app/server';
import { registerShutdown } from '@/app/shutdown';
import { createRealtimeServer } from '@/app/realtime/create-realtime-server';

async function main(): Promise<void> {
  preferIpv4();
  dotenv.config(process.env.ENV_FILE ? { path: process.env.ENV_FILE } : undefined);
  const config = loadEnv();
  const logger = createLogger(config);

  if (config.jwt.algorithm === 'HS256' && (config.isProduction || config.isStaging)) {
    logger.warn(
      'Access tokens are signed with HS256. Set JWT_ACCESS_PRIVATE_KEY and JWT_ACCESS_PUBLIC_KEY to use RS256.',
    );
  }

  const container = await createContainer(config, logger);
  const app = createApp(container);
  const server = await startServer(app, config);
  createRealtimeServer(server, container);
  registerShutdown({ server, container, logger, config });
  logger.info({ port: config.port, env: config.nodeEnv }, 'server started');
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
