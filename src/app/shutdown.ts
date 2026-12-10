import type { Server } from 'node:http';
import type { Logger } from 'pino';
import type { AppConfig } from '@/config/env';
import type { AppContainer } from '@/app/container';

export interface ShutdownDeps {
  server: Server;
  container: AppContainer;
  logger: Logger;
  config: AppConfig;
}

let shuttingDown = false;

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

export function registerShutdown(deps: ShutdownDeps): void {
  const shutdown = (signal: string, exitCode: number): void => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    deps.logger.info({ signal }, 'shutdown started');

    const timer = setTimeout(() => {
      deps.logger.fatal({ signal }, 'shutdown timed out');
      process.exit(1);
    }, deps.config.shutdownTimeoutMs);
    timer.unref();

    void (async () => {
      try {
        deps.container.realtime.close();
        await closeServer(deps.server);
        await deps.container.close();
        clearTimeout(timer);
        deps.logger.info({ signal }, 'shutdown complete');
        deps.logger.flush();
        process.exit(exitCode);
      } catch (error) {
        deps.logger.fatal({ err: error, signal }, 'shutdown failed');
        process.exit(1);
      }
    })();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM', 0));
  process.once('SIGINT', () => shutdown('SIGINT', 0));
  process.once('uncaughtException', (error) => {
    deps.logger.fatal({ err: error }, 'uncaught exception');
    shutdown('uncaughtException', 1);
  });
  process.once('unhandledRejection', (reason) => {
    deps.logger.fatal({ err: reason }, 'unhandled rejection');
    shutdown('unhandledRejection', 1);
  });
}
