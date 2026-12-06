import cors, { type CorsOptions } from 'cors';
import type { AppConfig } from '@/config/env';
import { AuthorizationError } from '@/shared/errors/app-error';

export function createCorsOptions(config: AppConfig): CorsOptions {
  const allowed = new Set(config.corsOrigins);
  return {
    origin(origin, callback) {
      if (!origin || allowed.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new AuthorizationError('Origin is not allowed'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset'],
    maxAge: 600,
  };
}

export function createCors(config: AppConfig): ReturnType<typeof cors> {
  return cors(createCorsOptions(config));
}
