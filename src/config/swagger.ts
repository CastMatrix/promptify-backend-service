import type { AppConfig } from '@/config/env';
import { coupleOpenApiPaths } from '@/config/couple-openapi';
import { spotifyOpenApiPaths } from '@/config/spotify-openapi';
import {
  appConfigOpenApiPaths,
  deviceOpenApiPaths,
  vinylOpenApiPaths,
} from '@/config/vinyl-openapi';

const errorSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: false },
    message: { type: 'string' },
    error: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        details: { nullable: true },
      },
    },
    meta: {
      type: 'object',
      properties: { requestId: { type: 'string', format: 'uuid' } },
    },
  },
} as const;

const userSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    email: { type: 'string', format: 'email' },
    name: { type: 'string' },
    avatarUrl: { type: 'string', nullable: true },
    status: { type: 'string', enum: ['active', 'suspended', 'deleted'] },
    roles: { type: 'array', items: { type: 'string' } },
    permissions: { type: 'array', items: { type: 'string' } },
    lastLoginAt: { type: 'string', format: 'date-time', nullable: true },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' },
  },
} as const;

const authDataSchema = {
  type: 'object',
  properties: {
    user: userSchema,
    accessToken: { type: 'string' },
    refreshToken: { type: 'string' },
    expiresIn: { type: 'string', example: '15m' },
    tokenType: { type: 'string', example: 'Bearer' },
  },
} as const;

function jsonResponse(description: string, dataSchema: object, withPagination = false) {
  return {
    description,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: dataSchema,
            meta: {
              type: 'object',
              properties: {
                requestId: { type: 'string', format: 'uuid' },
                pagination: withPagination
                  ? {
                      type: 'object',
                      properties: {
                        page: { type: 'integer' },
                        limit: { type: 'integer' },
                        totalItems: { type: 'integer' },
                        totalPages: { type: 'integer' },
                      },
                    }
                  : { nullable: true },
              },
            },
          },
        },
      },
    },
  };
}

const errorResponses = {
  '400': {
    description: 'Validation error',
    content: { 'application/json': { schema: errorSchema } },
  },
  '401': {
    description: 'Authentication error',
    content: { 'application/json': { schema: errorSchema } },
  },
  '403': {
    description: 'Authorization error',
    content: { 'application/json': { schema: errorSchema } },
  },
  '404': { description: 'Not found', content: { 'application/json': { schema: errorSchema } } },
  '409': { description: 'Conflict', content: { 'application/json': { schema: errorSchema } } },
  '429': { description: 'Rate limited', content: { 'application/json': { schema: errorSchema } } },
};

export function buildOpenApiSpec(config: AppConfig): Record<string, unknown> {
  const prefix = config.apiPrefix;
  return {
    openapi: '3.0.3',
    info: {
      title: 'Promptify Backend API',
      version: '1.0.0',
      description:
        'Modular monolith API. Access tokens use Authorization: Bearer. Refresh tokens are rotated and may be sent as an HTTP-only cookie or in the JSON body for non-browser clients. Do not store refresh tokens in localStorage.',
    },
    servers: [{ url: config.appUrl }],
    tags: [
      { name: 'Auth' },
      { name: 'Users' },
      { name: 'Roles' },
      { name: 'Couples' },
      { name: 'App config' },
      { name: 'Devices' },
      ...(config.features.vinylRecords ? [{ name: 'Vinyl' }] : []),
      ...(config.features.spotify
        ? [
            {
              name: 'Spotify',
              description:
                'Link a Spotify account, then call any personal-tier Web API path under /spotify. Catalog routes forward one Spotify endpoint each.',
            },
          ]
        : []),
    ],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
      schemas: { Error: errorSchema, User: userSchema, AuthResult: authDataSchema },
    },
    paths: {
      ...coupleOpenApiPaths(prefix),
      ...appConfigOpenApiPaths(prefix),
      ...deviceOpenApiPaths(prefix),
      ...(config.features.vinylRecords ? vinylOpenApiPaths(prefix) : {}),
      ...(config.features.spotify ? spotifyOpenApiPaths(prefix) : {}),
      [`${prefix}/auth/register`]: {
        post: {
          tags: ['Auth'],
          summary: 'Register a user',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'email', 'password'],
                  properties: {
                    name: { type: 'string' },
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', format: 'password' },
                  },
                },
              },
            },
          },
          responses: { '201': jsonResponse('Registered', authDataSchema), ...errorResponses },
        },
      },
      [`${prefix}/auth/login`]: {
        post: {
          tags: ['Auth'],
          summary: 'Log in',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', format: 'password' },
                  },
                },
              },
            },
          },
          responses: { '200': jsonResponse('Logged in', authDataSchema), ...errorResponses },
        },
      },
      [`${prefix}/auth/refresh`]: {
        post: {
          tags: ['Auth'],
          summary: 'Rotate a refresh token',
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { refreshToken: { type: 'string' } },
                },
              },
            },
          },
          responses: { '200': jsonResponse('Refreshed', authDataSchema), ...errorResponses },
        },
      },
      [`${prefix}/auth/logout`]: {
        post: {
          tags: ['Auth'],
          summary: 'Revoke the current session',
          security: [{ bearerAuth: [] }],
          responses: { '200': jsonResponse('Logged out', { nullable: true }), ...errorResponses },
        },
      },
      [`${prefix}/auth/logout-all`]: {
        post: {
          tags: ['Auth'],
          summary: 'Revoke every session for the current user',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': jsonResponse('Logged out everywhere', { nullable: true }),
            ...errorResponses,
          },
        },
      },
      [`${prefix}/auth/me`]: {
        get: {
          tags: ['Auth'],
          summary: 'Current user',
          security: [{ bearerAuth: [] }],
          responses: { '200': jsonResponse('Current user', userSchema), ...errorResponses },
        },
      },
      [`${prefix}/auth/google`]: {
        get: {
          tags: ['Auth'],
          summary: 'Start Google OAuth',
          responses: { '302': { description: 'Redirect to Google' } },
        },
      },
      [`${prefix}/auth/google/callback`]: {
        get: {
          tags: ['Auth'],
          summary: 'Google OAuth callback',
          parameters: [
            { name: 'code', in: 'query', schema: { type: 'string' } },
            { name: 'state', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': jsonResponse('Authenticated', authDataSchema), ...errorResponses },
        },
      },
      [`${prefix}/users`]: {
        get: {
          tags: ['Users'],
          summary: 'List users',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
            {
              name: 'sortBy',
              in: 'query',
              schema: { type: 'string', enum: ['createdAt', 'updatedAt', 'name', 'email'] },
            },
            { name: 'sortOrder', in: 'query', schema: { type: 'string', enum: ['ASC', 'DESC'] } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
            {
              name: 'status',
              in: 'query',
              schema: { type: 'string', enum: ['active', 'suspended'] },
            },
          ],
          responses: {
            '200': jsonResponse('Users', { type: 'array', items: userSchema }, true),
            ...errorResponses,
          },
        },
      },
      [`${prefix}/users/{id}`]: {
        get: {
          tags: ['Users'],
          summary: 'Get a user',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          responses: { '200': jsonResponse('User', userSchema), ...errorResponses },
        },
        patch: {
          tags: ['Users'],
          summary: 'Update a user name or avatar',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    avatarKey: { type: 'string', nullable: true },
                  },
                },
              },
            },
          },
          responses: { '200': jsonResponse('Updated', userSchema), ...errorResponses },
        },
        delete: {
          tags: ['Users'],
          summary: 'Soft-delete a user',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          responses: { '200': jsonResponse('Deleted', { nullable: true }), ...errorResponses },
        },
      },
      [`${prefix}/roles`]: {
        get: {
          tags: ['Roles'],
          summary: 'List roles',
          description: 'Requires roles:manage.',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': jsonResponse('Roles', { type: 'array', items: { type: 'object' } }),
            ...errorResponses,
          },
        },
      },
      [`${prefix}/permissions`]: {
        get: {
          tags: ['Roles'],
          summary: 'List permissions',
          description: 'Requires roles:manage.',
          security: [{ bearerAuth: [] }],
          responses: {
            '200': jsonResponse('Permissions', { type: 'array', items: { type: 'object' } }),
            ...errorResponses,
          },
        },
      },
      [`${prefix}/users/{id}/roles`]: {
        post: {
          tags: ['Roles'],
          summary: 'Assign a role',
          description:
            'Requires roles:manage. The actor must already hold every permission on the target role.',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['role'],
                  properties: { role: { type: 'string' } },
                },
              },
            },
          },
          responses: { '201': jsonResponse('Assigned', { type: 'object' }), ...errorResponses },
        },
      },
      [`${prefix}/users/{id}/roles/{roleId}`]: {
        delete: {
          tags: ['Roles'],
          summary: 'Remove a role',
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
            {
              name: 'roleId',
              in: 'path',
              required: true,
              schema: { type: 'string', format: 'uuid' },
            },
          ],
          responses: { '200': jsonResponse('Removed', { nullable: true }), ...errorResponses },
        },
      },
    },
  };
}
