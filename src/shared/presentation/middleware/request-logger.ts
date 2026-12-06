import type { IncomingMessage, ServerResponse } from 'node:http';
import pinoHttp from 'pino-http';
import type { Logger } from 'pino';
import type { Request } from 'express';

function pathOnly(url: string | undefined): string {
  if (!url) {
    return '';
  }
  const queryIndex = url.indexOf('?');
  return queryIndex === -1 ? url : url.slice(0, queryIndex);
}

export function createRequestLogger(logger: Logger): ReturnType<typeof pinoHttp> {
  return pinoHttp({
    logger,
    wrapSerializers: false,
    autoLogging: {
      ignore: (req) => pathOnly((req as IncomingMessage).url).startsWith('/health'),
    },
    customProps: (req) => ({ requestId: (req as Request).requestId }),
    genReqId: (req, res) => {
      const requestId = (req as Request).requestId;
      (res as ServerResponse).setHeader('X-Request-Id', requestId);
      return requestId;
    },
    serializers: {
      req(req: IncomingMessage) {
        return {
          id: (req as Request).requestId,
          method: req.method,
          url: pathOnly(req.url),
        };
      },
      res(res: ServerResponse) {
        return { statusCode: res.statusCode };
      },
    },
  });
}
