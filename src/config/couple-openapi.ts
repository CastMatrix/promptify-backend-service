const bearer = [{ bearerAuth: [] }];

function jsonBody(schema: object, required = true) {
  return {
    required,
    content: { 'application/json': { schema } },
  };
}

export function coupleOpenApiPaths(prefix: string): Record<string, unknown> {
  const home = { type: 'object' };
  const errors = {
    '400': { description: 'Validation error' },
    '401': { description: 'Authentication error' },
    '404': { description: 'Not found' },
    '409': { description: 'Conflict' },
    '429': { description: 'Rate limited' },
  };

  return {
    [`${prefix}/couples`]: {
      post: {
        tags: ['Couples'],
        summary: 'Create a pending home and invite code',
        security: bearer,
        responses: { '201': { description: 'Home created' }, ...errors },
      },
    },
    [`${prefix}/couples/join`]: {
      post: {
        tags: ['Couples'],
        summary: 'Join a home with an invite code',
        description: 'Limited to 10 attempts per 15 minutes per user.',
        security: bearer,
        requestBody: jsonBody({
          type: 'object',
          required: ['code'],
          properties: { code: { type: 'string', example: 'K7P-92X' } },
        }),
        responses: {
          '200': { description: 'Home linked', content: { 'application/json': { schema: home } } },
          ...errors,
        },
      },
    },
    [`${prefix}/couples/current`]: {
      get: {
        tags: ['Couples'],
        summary: 'Read the caller’s pending or linked home',
        security: bearer,
        responses: { '200': { description: 'Current home' }, ...errors },
      },
      delete: {
        tags: ['Couples'],
        summary: 'Unlink the current home',
        security: bearer,
        responses: { '200': { description: 'Home unlinked' }, ...errors },
      },
    },
    [`${prefix}/couples/current/presence`]: {
      post: {
        tags: ['Couples'],
        summary: 'Record that the caller is looking at Today',
        security: bearer,
        responses: { '200': { description: 'Presence' }, ...errors },
      },
    },
    [`${prefix}/couples/current/distance`]: {
      patch: {
        tags: ['Couples'],
        summary: 'Set the shared distance',
        security: bearer,
        requestBody: jsonBody({
          type: 'object',
          required: ['together'],
          properties: {
            together: { type: 'boolean' },
            kilometers: { type: 'integer', minimum: 0, maximum: 20000 },
          },
        }),
        responses: { '200': { description: 'Distance updated' }, ...errors },
      },
    },
    [`${prefix}/couples/current/mood`]: {
      put: {
        tags: ['Couples'],
        summary: 'Replace the caller’s mood and store a mood memory',
        security: bearer,
        requestBody: jsonBody({
          type: 'object',
          required: ['emoji', 'label'],
          properties: {
            emoji: { type: 'string' },
            label: { type: 'string' },
            note: { type: 'string', maxLength: 40 },
          },
        }),
        responses: { '200': { description: 'Mood updated' }, ...errors },
      },
    },
    [`${prefix}/couples/current/memories`]: {
      get: {
        tags: ['Couples'],
        summary: 'List vault memories',
        security: bearer,
        parameters: [
          {
            name: 'kind',
            in: 'query',
            schema: { type: 'string', enum: ['doodle', 'snap', 'qa', 'mood'] },
          },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 50 } },
        ],
        responses: { '200': { description: 'Memories' }, ...errors },
      },
      post: {
        tags: ['Couples'],
        summary: 'Save a doodle or snap',
        security: bearer,
        requestBody: jsonBody({ type: 'object' }),
        responses: { '201': { description: 'Memory created' }, ...errors },
      },
    },
    [`${prefix}/couples/current/memories/{memoryId}/reaction`]: {
      post: {
        tags: ['Couples'],
        summary: 'Set the partner reaction on a memory',
        security: bearer,
        parameters: [
          {
            name: 'memoryId',
            in: 'path',
            required: true,
            schema: { type: 'string', format: 'uuid' },
          },
        ],
        requestBody: jsonBody({
          type: 'object',
          required: ['emoji'],
          properties: { emoji: { type: 'string', enum: ['❤️', '🔥', '🥰', '😂', '😢'] } },
        }),
        responses: { '200': { description: 'Reaction saved' }, ...errors },
      },
    },
    [`${prefix}/couples/current/question`]: {
      get: {
        tags: ['Couples'],
        summary: 'Read the active daily question',
        security: bearer,
        responses: { '200': { description: 'Daily question' }, ...errors },
      },
    },
    [`${prefix}/couples/current/question/answers`]: {
      post: {
        tags: ['Couples'],
        summary: 'Submit the caller’s answer. A second submit conflicts.',
        security: bearer,
        requestBody: jsonBody({
          type: 'object',
          required: ['answer'],
          properties: { answer: { type: 'string', minLength: 1, maxLength: 500 } },
        }),
        responses: { '201': { description: 'Answer stored' }, ...errors },
      },
    },
    [`${prefix}/couples/current/meetup`]: {
      put: {
        tags: ['Couples'],
        summary: 'Replace the couple’s meetup',
        security: bearer,
        requestBody: jsonBody({
          type: 'object',
          required: ['title', 'meetupAt'],
          properties: {
            title: { type: 'string' },
            meetupAt: { type: 'string', format: 'date-time' },
          },
        }),
        responses: { '200': { description: 'Meetup saved' }, ...errors },
      },
    },
    [`${prefix}/couples/current/milestones`]: {
      get: {
        tags: ['Couples'],
        summary: 'List milestones, oldest first',
        security: bearer,
        responses: { '200': { description: 'Milestones' }, ...errors },
      },
      post: {
        tags: ['Couples'],
        summary: 'Add a milestone',
        security: bearer,
        requestBody: jsonBody({
          type: 'object',
          required: ['label'],
          properties: { label: { type: 'string', maxLength: 60 } },
        }),
        responses: { '201': { description: 'Milestone created' }, ...errors },
      },
    },
  };
}
