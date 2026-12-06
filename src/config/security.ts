import helmet from 'helmet';
import type { AppConfig } from '@/config/env';

export function createSecurityHeaders(config: AppConfig): ReturnType<typeof helmet> {
  return helmet({
    contentSecurityPolicy: config.swaggerEnabled ? false : undefined,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'no-referrer' },
  });
}
