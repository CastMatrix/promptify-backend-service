import type { Response } from 'express';
import type { PaginationMeta } from '@/shared/application/services/pagination';
import type { ErrorBody } from '@/shared/errors/app-error';
import type { AppError } from '@/shared/errors/app-error';

export interface SuccessBody<T> {
  success: true;
  message: string;
  data: T;
  meta: {
    requestId: string;
    pagination: PaginationMeta | null;
  };
}

export function sendSuccess<T>(
  res: Response,
  input: {
    status?: number;
    message: string;
    data: T;
    pagination?: PaginationMeta | null;
  },
): void {
  const body: SuccessBody<T> = {
    success: true,
    message: input.message,
    data: input.data,
    meta: {
      requestId: res.req.requestId,
      pagination: input.pagination ?? null,
    },
  };
  res.status(input.status ?? 200).json(body);
}

export function sendError(res: Response, error: AppError): void {
  const body: ErrorBody = {
    success: false,
    message: error.message,
    error: {
      code: error.code,
      details: error.details ?? null,
    },
    meta: {
      requestId: res.req.requestId ?? 'unknown',
    },
  };
  res.status(error.statusCode).json(body);
}
