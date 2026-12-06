import type { Request } from 'express';
import type { ClientMetadata } from '@/modules/auth/application/dto/auth-result';

export function readClientMetadata(req: Request): ClientMetadata {
  return {
    userAgent: req.get('user-agent') ?? null,
    ipAddress: req.ip || null,
  };
}

export function readCookie(req: Request, name: string): string | undefined {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
