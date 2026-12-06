import type { NextFunction, Request, Response } from 'express';
import { ValidationError } from '@/shared/errors/app-error';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH']);

export function requireJsonContentType(req: Request, _res: Response, next: NextFunction): void {
  if (!WRITE_METHODS.has(req.method)) {
    next();
    return;
  }

  const length = Number(req.header('content-length') ?? '0');
  if (!Number.isFinite(length) || length <= 0) {
    next();
    return;
  }

  const contentType = req.header('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    next(new ValidationError('Content-Type must be application/json'));
    return;
  }
  next();
}
