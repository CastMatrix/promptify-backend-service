import { SPOTIFY_OPERATIONS } from '@/modules/spotify/domain/catalog';

type PathItem = Record<string, unknown>;

function add(
  paths: Record<string, PathItem>,
  path: string,
  method: string,
  operation: Record<string, unknown>,
): void {
  const existing = paths[path] ?? {};
  existing[method] = operation;
  paths[path] = existing;
}

const errorResponses = {
  '400': { description: 'Validation error' },
  '401': { description: 'Authentication error' },
  '403': { description: 'Authorization error' },
  '404': { description: 'Not found' },
  '409': { description: 'Spotify is not configured, or no account is connected' },
  '429': { description: 'Rate limited' },
};

export function spotifyOpenApiPaths(prefix: string): Record<string, PathItem> {
  const paths: Record<string, PathItem> = {};
  const secured = [{ bearerAuth: [] }];

  add(paths, `${prefix}/spotify/connect`, 'post', {
    tags: ['Spotify'],
    summary: 'Start Spotify authorization',
    description:
      'Returns the Spotify consent URL. The signed-in user is bound to a one-time state stored for 10 minutes.',
    security: secured,
    responses: { '200': { description: 'Authorization URL' }, ...errorResponses },
  });
  add(paths, `${prefix}/spotify/callback`, 'get', {
    tags: ['Spotify'],
    summary: 'Spotify authorization callback',
    parameters: [
      { name: 'code', in: 'query', schema: { type: 'string' } },
      { name: 'state', in: 'query', schema: { type: 'string' } },
      { name: 'error', in: 'query', schema: { type: 'string' } },
    ],
    responses: {
      '200': { description: 'Account linked' },
      '302': { description: 'Browser redirect' },
      ...errorResponses,
    },
  });
  add(paths, `${prefix}/spotify/connection`, 'get', {
    tags: ['Spotify'],
    summary: 'Spotify connection status',
    description: 'Does not return access or refresh tokens.',
    security: secured,
    responses: { '200': { description: 'Connection status' }, ...errorResponses },
  });
  add(paths, `${prefix}/spotify/connection`, 'delete', {
    tags: ['Spotify'],
    summary: 'Disconnect Spotify',
    security: secured,
    responses: { '200': { description: 'Disconnected' }, ...errorResponses },
  });
  add(paths, `${prefix}/spotify/operations`, 'get', {
    tags: ['Spotify'],
    summary: 'List mirrored Spotify operations',
    security: secured,
    responses: { '200': { description: 'Operation catalog' }, ...errorResponses },
  });

  for (const operation of SPOTIFY_OPERATIONS) {
    const parameters = [
      ...[...operation.path.matchAll(/\{([A-Za-z0-9_]+)\}/g)].map((match) => ({
        name: match[1],
        in: 'path',
        required: true,
        schema: { type: 'string' },
      })),
      ...operation.query.map((name) => ({
        name,
        in: 'query',
        schema: { type: 'string' },
      })),
    ];
    const requestBody =
      operation.body === 'none'
        ? undefined
        : {
            required: operation.body === 'jpeg',
            content: {
              'application/json': {
                schema:
                  operation.body === 'jpeg'
                    ? {
                        type: 'object',
                        required: ['imageBase64'],
                        properties: {
                          imageBase64: {
                            type: 'string',
                            description:
                              'Base64 JPEG, or a data:image/jpeg;base64 URL, up to 256KB',
                          },
                        },
                      }
                    : { type: 'object', additionalProperties: true },
              },
            },
          };
    add(paths, `${prefix}/spotify${operation.path}`, operation.method, {
      tags: ['Spotify'],
      operationId: operation.operationId,
      summary: operation.summary,
      description: `Forwards to Spotify ${operation.method.toUpperCase()} ${operation.path}. Scopes: ${
        operation.scopes.join(', ') || 'any valid user token'
      }.`,
      security: secured,
      parameters,
      ...(requestBody ? { requestBody } : {}),
      responses: { '200': { description: operation.summary }, ...errorResponses },
    });
  }

  return paths;
}
