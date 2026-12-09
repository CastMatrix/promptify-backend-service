import { createRequire } from 'node:module';
import pino, { type Logger, type LoggerOptions } from 'pino';
import type { AppConfig } from '@/config/env';
import { requestContext } from '@/shared/infrastructure/logging/request-context';

const nodeRequire = createRequire(__filename);

function prettyTransportAvailable(): boolean {
  try {
    nodeRequire.resolve('pino-pretty');
    return true;
  } catch {
    return false;
  }
}

export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-refresh-token"]',
  'req.body.password',
  'req.body.refreshToken',
  'req.body.accessToken',
  'req.body.code',
  'req.query.code',
  'req.body.imageBase64',
  'req.body.id_token',
  'req.body.clientSecret',
  'password',
  'passwordHash',
  'accessToken',
  'refreshToken',
  'token',
  'tokenHash',
  'authorization',
  'cookie',
  'id_token',
  'clientSecret',
  'DATABASE_URL',
  'REDIS_URL',
  '*.password',
  '*.passwordHash',
  '*.accessToken',
  '*.refreshToken',
  '*.token',
  '*.tokenHash',
  '*.authorization',
  '*.cookie',
  '*.id_token',
  '*.clientSecret',
  '*.code',
  '*.imageBase64',
  'access_token',
  'refresh_token',
  '*.access_token',
  '*.refresh_token',
];

export function buildLoggerOptions(
  config: Pick<AppConfig, 'logLevel' | 'isDevelopment'>,
): LoggerOptions {
  return {
    level: config.logLevel,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    mixin() {
      const store = requestContext.getStore();
      return store ? { requestId: store.requestId } : {};
    },
    serializers: {
      err: pino.stdSerializers.err,
    },
    ...(config.isDevelopment && prettyTransportAvailable()
      ? {
          transport: {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:standard', ignore: 'pid,hostname' },
          },
        }
      : {}),
  };
}

export function createLogger(config: AppConfig): Logger {
  return pino(buildLoggerOptions(config));
}
