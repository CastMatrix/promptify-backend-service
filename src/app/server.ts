import type { Server } from 'node:http';
import type { Express } from 'express';
import type { AppConfig } from '@/config/env';

export function startServer(app: Express, config: AppConfig): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(config.port, () => {
      server.keepAliveTimeout = 65_000;
      server.headersTimeout = 66_000;
      resolve(server);
    });
    server.once('error', reject);
  });
}
