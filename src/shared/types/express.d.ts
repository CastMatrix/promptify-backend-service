export interface AuthContext {
  userId: string;
  sessionId: string;
  roles: string[];
  permissions: Set<string>;
}

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
  headers?: unknown;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      validated?: ValidatedRequestData;
      auth?: AuthContext;
    }
  }
}

export {};
