import { Router } from 'express';
import type { Redis } from 'ioredis';
import type { Sequelize } from 'sequelize';
import type { Logger } from 'pino';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';
import type { EmailNotificationQueue } from '@/queues/email-notifications.queue';

export function createHealthRouter(deps: {
  sequelize: Sequelize;
  redis: Redis;
  emailQueue: EmailNotificationQueue;
  workersEnabled: boolean;
  logger: Logger;
}): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.status(200).json({ status: 'ok', requestId: _req.requestId });
  });

  router.get('/live', (_req, res) => {
    res.status(200).json({ status: 'ok', requestId: _req.requestId });
  });

  router.get(
    '/ready',
    asyncHandler(async (req, res) => {
      const checks: {
        postgres: 'up' | 'down';
        redis: 'up' | 'down';
        queue: 'up' | 'down' | 'disabled';
      } = {
        postgres: 'down',
        redis: 'down',
        queue: deps.workersEnabled ? 'down' : 'disabled',
      };

      try {
        await deps.sequelize.authenticate();
        checks.postgres = 'up';
      } catch (error) {
        deps.logger.error(
          { err: error, requestId: req.requestId },
          'postgres readiness check failed',
        );
      }

      try {
        const pong = await deps.redis.ping();
        checks.redis = pong === 'PONG' ? 'up' : 'down';
      } catch (error) {
        deps.logger.error({ err: error, requestId: req.requestId }, 'redis readiness check failed');
      }

      if (deps.workersEnabled && checks.redis === 'up') {
        checks.queue = await deps.emailQueue.health();
      }

      const ready = checks.postgres === 'up' && checks.redis === 'up' && checks.queue !== 'down';
      res.status(ready ? 200 : 503).json({
        status: ready ? 'ok' : 'unavailable',
        checks,
        requestId: req.requestId,
      });
    }),
  );

  return router;
}
