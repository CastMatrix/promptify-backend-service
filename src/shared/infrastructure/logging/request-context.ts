import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestLogContext {
  requestId: string;
}

export const requestContext = new AsyncLocalStorage<RequestLogContext>();
