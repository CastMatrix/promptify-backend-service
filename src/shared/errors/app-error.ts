export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTHENTICATION_ERROR'
  | 'AUTHORIZATION_ERROR'
  | 'NOT_FOUND'
  | 'FEATURE_DISABLED'
  | 'CONFLICT'
  | 'DATABASE_ERROR'
  | 'RATE_LIMITED'
  | 'INTERNAL_SERVER_ERROR';

export interface ErrorBody {
  success: false;
  message: string;
  error: {
    code: ErrorCode;
    details: unknown;
  };
  meta: {
    requestId: string;
  };
}

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details: unknown;
  readonly isOperational: boolean;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details: unknown = null,
    options?: { cause?: unknown; operational?: boolean },
  ) {
    super(message, { cause: options?.cause });
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details ?? null;
    this.isOperational = options?.operational ?? true;
  }
}

export class ValidationError extends AppError {
  constructor(
    message = 'Request validation failed',
    details: unknown = null,
    options?: { cause?: unknown },
  ) {
    super(400, 'VALIDATION_ERROR', message, details, options);
  }
}

export class AuthenticationError extends AppError {
  constructor(
    message = 'Authentication required',
    details: unknown = null,
    options?: { cause?: unknown },
  ) {
    super(401, 'AUTHENTICATION_ERROR', message, details, options);
  }
}

export class AuthorizationError extends AppError {
  constructor(
    message = 'You do not have permission to perform this action',
    details: unknown = null,
    options?: { cause?: unknown },
  ) {
    super(403, 'AUTHORIZATION_ERROR', message, details, options);
  }
}

export class NotFoundError extends AppError {
  constructor(
    message = 'Resource not found',
    details: unknown = null,
    options?: { cause?: unknown },
  ) {
    super(404, 'NOT_FOUND', message, details, options);
  }
}

/** A route that exists but is switched off by a feature flag. Clients hide the feature on this code. */
export class FeatureDisabledError extends AppError {
  constructor(feature: string) {
    super(404, 'FEATURE_DISABLED', `${feature} is not available`, { feature });
  }
}

export class ConflictError extends AppError {
  constructor(
    message = 'Request conflicts with the current resource state',
    details: unknown = null,
    options?: { cause?: unknown },
  ) {
    super(409, 'CONFLICT', message, details, options);
  }
}

export class DatabaseError extends AppError {
  constructor(message = 'Database is unavailable', options?: { cause?: unknown }) {
    super(503, 'DATABASE_ERROR', message, null, options);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests', options?: { cause?: unknown }) {
    super(429, 'RATE_LIMITED', message, null, options);
  }
}

export class InternalServerError extends AppError {
  constructor(message = 'An unexpected error occurred', options?: { cause?: unknown }) {
    super(500, 'INTERNAL_SERVER_ERROR', message, null, { ...options, operational: false });
  }
}
