import {
  ConnectionError,
  ConnectionRefusedError,
  DatabaseError as SequelizeDatabaseError,
  ForeignKeyConstraintError,
  TimeoutError,
  UniqueConstraintError,
  ValidationError as SequelizeValidationError,
} from 'sequelize';
import { ZodError } from 'zod';
import { DomainException } from '@/shared/domain/domain-exception';
import {
  AppError,
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  DatabaseError,
  InternalServerError,
  NotFoundError,
  ValidationError,
} from '@/shared/errors/app-error';

export interface ErrorMappingOptions {
  exposeInternalMessage: boolean;
}

interface FieldIssue {
  path: string;
  message: string;
}

function zodIssues(error: ZodError, prefix: string): FieldIssue[] {
  return error.issues.map((issue) => ({
    path: [prefix, ...issue.path.map(String)].filter(Boolean).join('.'),
    message: issue.message,
  }));
}

function domainToAppError(error: DomainException): AppError {
  switch (error.code) {
    case 'INVALID_EMAIL':
    case 'INVALID_NAME':
    case 'WEAK_PASSWORD':
    case 'INVALID_STATUS':
      return new ValidationError(error.message, null, { cause: error });
    case 'EMAIL_ALREADY_EXISTS':
    case 'PLAYBACK_NOT_STARTED':
    case 'NO_TRACK_SELECTED':
      return new ConflictError(error.message, null, { cause: error });
    case 'ACCOUNT_DISABLED':
      return new AuthorizationError(error.message, null, { cause: error });
    case 'ACCOUNT_UNAVAILABLE':
      return new AuthenticationError('Invalid email or password', null, { cause: error });
    case 'USER_NOT_FOUND':
    case 'ROLE_NOT_FOUND':
    case 'TRACK_NOT_FOUND':
      return new NotFoundError(error.message, null, { cause: error });
    default:
      return new ValidationError(error.message, null, { cause: error });
  }
}

function isConnectionProblem(error: unknown): boolean {
  if (
    error instanceof ConnectionError ||
    error instanceof ConnectionRefusedError ||
    error instanceof TimeoutError
  ) {
    return true;
  }
  if (!error || typeof error !== 'object' || !('name' in error)) {
    return false;
  }
  const name = String(error.name);
  return name.includes('Connection') || name.includes('Timeout') || name === 'HostNotFoundError';
}

function sequelizeToAppError(error: unknown): AppError | null {
  if (error instanceof UniqueConstraintError) {
    const fields = error.fields ? Object.keys(error.fields) : [];
    return new ConflictError(
      'A record with this value already exists',
      fields.length > 0 ? { fields } : null,
      {
        cause: error,
      },
    );
  }
  if (error instanceof ForeignKeyConstraintError) {
    return new ConflictError('Related resource constraint failed', null, { cause: error });
  }
  if (error instanceof SequelizeValidationError) {
    const details = error.errors.map((item) => ({
      path: item.path ?? 'unknown',
      message: item.message,
    }));
    return new ValidationError('Request validation failed', details, { cause: error });
  }
  if (isConnectionProblem(error)) {
    return new DatabaseError('Database is unavailable', { cause: error });
  }
  if (error instanceof SequelizeDatabaseError) {
    return new InternalServerError('An unexpected error occurred', { cause: error });
  }
  return null;
}

function isMalformedJson(error: unknown): boolean {
  if (!(error instanceof SyntaxError)) {
    return false;
  }
  const withStatus = error as SyntaxError & { status?: number; type?: string };
  return withStatus.status === 400 || withStatus.type === 'entity.parse.failed';
}

function isPayloadTooLarge(error: unknown): boolean {
  return Boolean(
    error && typeof error === 'object' && 'name' in error && error.name === 'PayloadTooLargeError',
  );
}

export function normalizeError(error: unknown, options: ErrorMappingOptions): AppError {
  if (error instanceof AppError) {
    if (!options.exposeInternalMessage && error.statusCode >= 500) {
      return new InternalServerError('An unexpected error occurred', { cause: error });
    }
    return error;
  }

  if (error instanceof ZodError) {
    return new ValidationError('Request validation failed', zodIssues(error, ''));
  }

  if (error instanceof DomainException) {
    return domainToAppError(error);
  }

  const sequelizeError = sequelizeToAppError(error);
  if (sequelizeError) {
    if (!options.exposeInternalMessage && sequelizeError.statusCode >= 500) {
      return new InternalServerError('An unexpected error occurred', { cause: error });
    }
    return sequelizeError;
  }

  if (isMalformedJson(error)) {
    return new ValidationError('Malformed JSON body', null, { cause: error });
  }

  if (isPayloadTooLarge(error)) {
    return new ValidationError('Request body is too large', null, { cause: error });
  }

  if (options.exposeInternalMessage && error instanceof Error) {
    return new InternalServerError(error.message, { cause: error });
  }

  return new InternalServerError('An unexpected error occurred', { cause: error });
}

export function validationIssues(error: ZodError, prefix: string): FieldIssue[] {
  return zodIssues(error, prefix);
}
