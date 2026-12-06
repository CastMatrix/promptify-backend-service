import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '@/shared/errors/app-error';
import { validationIssues } from '@/shared/errors/map-error';

export interface RequestSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
  headers?: ZodType;
}

export function validate(schemas: RequestSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const issues = [];
    const validated: NonNullable<Request['validated']> = {};

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        issues.push(...validationIssues(result.error, 'body'));
      } else {
        validated.body = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        issues.push(...validationIssues(result.error, 'query'));
      } else {
        validated.query = result.data;
      }
    }

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        issues.push(...validationIssues(result.error, 'params'));
      } else {
        validated.params = result.data;
      }
    }

    if (schemas.headers) {
      const result = schemas.headers.safeParse(req.headers);
      if (!result.success) {
        issues.push(...validationIssues(result.error, 'headers'));
      } else {
        validated.headers = result.data;
      }
    }

    if (issues.length > 0) {
      next(new ValidationError('Request validation failed', issues));
      return;
    }

    req.validated = validated;
    next();
  };
}
