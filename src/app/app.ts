import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import type { AppContainer } from '@/app/container';
import { registerRoutes } from '@/app/register-routes';
import { createCors } from '@/config/cors';
import { createSecurityHeaders } from '@/config/security';
import { buildOpenApiSpec } from '@/config/swagger';
import { createGlobalRateLimiter } from '@/shared/presentation/middleware/rate-limit';
import { requestIdMiddleware } from '@/shared/presentation/middleware/request-id';
import { createRequestLogger } from '@/shared/presentation/middleware/request-logger';
import { requireJsonContentType } from '@/shared/presentation/middleware/content-type';
import { createErrorHandler } from '@/shared/presentation/middleware/error-handler';
import { notFoundHandler } from '@/shared/presentation/middleware/not-found';
import { createHealthRouter } from '@/shared/presentation/health/health.routes';
import { LocalObjectStorage } from '@/shared/infrastructure/storage/local-object-storage';
import { LOCAL_STORAGE_ROUTE } from '@/shared/infrastructure/storage/create-object-storage';
import { createLocalStorageRouter } from '@/shared/presentation/storage/local-storage.routes';

export function createApp(container: AppContainer): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', container.config.trustProxy);

  app.use(requestIdMiddleware);
  app.use(createSecurityHeaders(container.config));
  app.use(createCors(container.config));
  app.use(createRequestLogger(container.logger));
  if (container.objectStorage instanceof LocalObjectStorage) {
    app.use(
      `${container.config.apiPrefix}${LOCAL_STORAGE_ROUTE}`,
      createLocalStorageRouter(container.objectStorage),
    );
  }
  app.use(requireJsonContentType);
  app.use(express.json({ limit: container.config.bodyLimit }));
  app.use(cookieParser());

  app.use(
    '/health',
    createHealthRouter({
      sequelize: container.sequelize,
      redis: container.redis,
      emailQueue: container.emailQueue,
      workersEnabled: container.config.workersEnabled,
      logger: container.logger,
    }),
  );

  if (container.config.swaggerEnabled) {
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(buildOpenApiSpec(container.config)));
  }

  app.use(
    container.config.apiPrefix,
    createGlobalRateLimiter(
      container.redis,
      container.config.rateLimit.prefix,
      container.config.rateLimit.max,
      container.config.rateLimit.windowMs,
    ),
  );
  app.use(container.config.apiPrefix, registerRoutes(container));
  app.use(notFoundHandler);
  app.use(createErrorHandler(container.logger, container.config.exposeInternalErrors));
  return app;
}
