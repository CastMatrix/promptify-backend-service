import type { Request, Response } from 'express';
import { NotFoundError } from '@/shared/errors/app-error';
import { sendError } from '@/shared/presentation/http/api-response';

export function notFoundHandler(_req: Request, res: Response): void {
  sendError(res, new NotFoundError('Resource not found'));
}
