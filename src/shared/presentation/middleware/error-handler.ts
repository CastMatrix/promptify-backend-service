import type { NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import { normalizeError } from '@/shared/errors/map-error';
import { sendError } from '@/shared/presentation/http/api-response';

export function createErrorHandler(logger: Logger, exposeInternalErrors: boolean) {
  return (error: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const appError = normalizeError(error, { exposeInternalMessage: exposeInternalErrors });
    const logContext = {
      err: error,
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      code: appError.code,
    };

    if (appError.statusCode >= 500) {
      logger.error(logContext, 'request failed');
    } else {
      logger.warn(logContext, appError.message);
    }

    if (res.headersSent) {
      return;
    }
    sendError(res, appError);
  };
}
