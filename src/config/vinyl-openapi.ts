const bearer = [{ bearerAuth: [] }];

function jsonBody(schema: object) {
  return { required: true, content: { 'application/json': { schema } } };
}

const errors = {
  '400': { description: 'Validation error' },
  '401': { description: 'Authentication error' },
  '404': { description: 'Not found, or the feature is turned off (FEATURE_DISABLED)' },
  '409': { description: 'Conflict' },
  '429': { description: 'Rate limited' },
};

const recordId = {
  name: 'recordId',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};

const recordFields = {
  title: { type: 'string', maxLength: 60, example: 'When I Miss You' },
  labelColor: { type: 'string', example: '#E9B7C9' },
  labelText: { type: 'string', maxLength: 40, nullable: true },
  coverPhotoKey: { type: 'string', nullable: true, description: 'Key from POST /vinyl/uploads' },
  revealMessage: { type: 'string', maxLength: 500, nullable: true },
  revealPhotoKey: { type: 'string', nullable: true },
};

const record = { description: 'Record with signed media URLs' };

export function appConfigOpenApiPaths(prefix: string): Record<string, unknown> {
  return {
    [`${prefix}/app-config`]: {
      get: {
        tags: ['App config'],
        summary: 'Feature flags and limits the app reads before showing features',
        responses: { '200': { description: 'Flags, realtime path, and vinyl limits' } },
      },
    },
  };
}

export function deviceOpenApiPaths(prefix: string): Record<string, unknown> {
  const token = {
    type: 'object',
    required: ['token'],
    properties: {
      token: { type: 'string' },
      platform: { type: 'string', enum: ['android', 'ios'] },
    },
  };
  return {
    [`${prefix}/devices/push-token`]: {
      put: {
        tags: ['Devices'],
        summary: 'Register this device for push notifications',
        security: bearer,
        requestBody: jsonBody({ ...token, required: ['token', 'platform'] }),
        responses: { '200': { description: 'Registered' }, ...errors },
      },
      delete: {
        tags: ['Devices'],
        summary: 'Stop push notifications on this device',
        security: bearer,
        requestBody: jsonBody(token),
        responses: { '200': { description: 'Removed' }, ...errors },
      },
    },
  };
}

export function vinylOpenApiPaths(prefix: string): Record<string, unknown> {
  return {
    [`${prefix}/vinyl/uploads`]: {
      post: {
        tags: ['Vinyl'],
        summary: 'Get a signed URL to upload audio or a photo',
        description:
          'PUT the file to uploadUrl with the returned headers and the exact declared size, then attach the key to a record or track.',
        security: bearer,
        requestBody: jsonBody({
          type: 'object',
          required: ['purpose', 'contentType', 'sizeBytes'],
          properties: {
            purpose: { type: 'string', enum: ['track-audio', 'cover-photo', 'reveal-photo', 'capsule-video'] },
            contentType: { type: 'string', example: 'audio/mp4' },
            sizeBytes: { type: 'integer' },
          },
        }),
        responses: { '201': { description: 'Upload ticket' }, ...errors },
      },
    },
    [`${prefix}/vinyl/records`]: {
      get: {
        tags: ['Vinyl'],
        summary: 'List records for the caller’s home',
        security: bearer,
        parameters: [
          {
            name: 'box',
            in: 'query',
            schema: { type: 'string', enum: ['received', 'sent', 'all'], default: 'all' },
          },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Record summaries' }, ...errors },
      },
      post: {
        tags: ['Vinyl'],
        summary: 'Create a draft record',
        security: bearer,
        requestBody: jsonBody({
          type: 'object',
          required: ['title', 'labelColor'],
          properties: recordFields,
        }),
        responses: { '201': record, ...errors },
      },
    },
    [`${prefix}/vinyl/records/{recordId}`]: {
      get: {
        tags: ['Vinyl'],
        summary: 'Read a record with its tracks',
        description:
          'The hidden message stays locked for the recipient until they finish the record.',
        security: bearer,
        parameters: [recordId],
        responses: { '200': record, ...errors },
      },
      patch: {
        tags: ['Vinyl'],
        summary: 'Edit a draft record',
        security: bearer,
        parameters: [recordId],
        requestBody: jsonBody({ type: 'object', properties: recordFields }),
        responses: { '200': record, ...errors },
      },
      delete: {
        tags: ['Vinyl'],
        summary: 'Delete a record you made',
        security: bearer,
        parameters: [recordId],
        responses: { '200': { description: 'Deleted' }, ...errors },
      },
    },
    [`${prefix}/vinyl/records/{recordId}/tracks`]: {
      post: {
        tags: ['Vinyl'],
        summary: 'Add a voice track to side A or B',
        security: bearer,
        parameters: [recordId],
        requestBody: jsonBody({
          type: 'object',
          required: ['side', 'title', 'audioKey', 'durationMs'],
          properties: {
            side: { type: 'string', enum: ['A', 'B'] },
            title: { type: 'string', maxLength: 60 },
            audioKey: { type: 'string' },
            durationMs: { type: 'integer' },
          },
        }),
        responses: { '201': record, ...errors },
      },
    },
    [`${prefix}/vinyl/records/{recordId}/tracks/{trackId}`]: {
      delete: {
        tags: ['Vinyl'],
        summary: 'Remove a track from a draft',
        security: bearer,
        parameters: [
          recordId,
          {
            name: 'trackId',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        responses: { '200': record, ...errors },
      },
    },
    [`${prefix}/vinyl/records/{recordId}/send`]: {
      post: {
        tags: ['Vinyl'],
        summary: 'Send the record to your partner',
        description:
          'Emits vinyl:record over Socket.IO, or a push notification when the partner is away.',
        security: bearer,
        parameters: [recordId],
        responses: { '200': record, ...errors },
      },
    },
    [`${prefix}/vinyl/records/{recordId}/complete`]: {
      post: {
        tags: ['Vinyl'],
        summary: 'Finish listening and unlock the hidden message',
        security: bearer,
        parameters: [recordId],
        responses: { '200': record, ...errors },
      },
    },
    [`${prefix}/vinyl/session`]: {
      get: {
        tags: ['Vinyl'],
        summary: 'Shared turntable state for resync after reconnecting',
        description:
          'Listen Together runs over Socket.IO: vinyl:play, pause, resume, seek, track, side, stop, sync, and listening.',
        security: bearer,
        responses: { '200': { description: 'Playback snapshot with serverTime' }, ...errors },
      },
    },
  };
}
