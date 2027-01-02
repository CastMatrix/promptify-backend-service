import { z } from 'zod';
import {
  ANSWER_MAX_LENGTH,
  COORDINATE_MAX,
  DOODLE_MAX_POINTS,
  DOODLE_MAX_STROKES,
  DOODLE_WIDTHS,
  INVITE_CODE_PATTERN,
  KILOMETER_MAX,
  MEETUP_TITLE_MAX_LENGTH,
  MILESTONE_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  isMoodPair,
  isReactionEmoji,
  REACTION_EMOJI_MAX_LENGTH,
} from '@/modules/couples/domain/catalog';
import { MAX_AUDIO_BYTES } from '@/modules/vinyl/domain/rules';

const strokeSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'color must be #RRGGBB'),
    width: z.union([
      z.literal(DOODLE_WIDTHS[0]),
      z.literal(DOODLE_WIDTHS[1]),
      z.literal(DOODLE_WIDTHS[2]),
    ]),
    points: z
      .array(
        z
          .object({
            x: z.number().min(0).max(COORDINATE_MAX),
            y: z.number().min(0).max(COORDINATE_MAX),
          })
          .strict(),
      )
      .min(1)
      .max(DOODLE_MAX_POINTS),
  })
  .strict();

const doodleSchema = z
  .object({
    kind: z.literal('doodle'),
    strokes: z.array(strokeSchema).min(1).max(DOODLE_MAX_STROKES),
    note: z.string().trim().max(NOTE_MAX_LENGTH).optional(),
  })
  .strict();

const snapSchema = z
  .object({
    kind: z.literal('snap'),
    mediaKey: z.string().trim().min(1).max(300),
    note: z.string().trim().max(NOTE_MAX_LENGTH).optional(),
    voiceMediaKey: z.string().trim().min(1).max(300).optional(),
    voiceDurationMs: z.number().int().min(1).max(120_000).optional(),
    voiceWaveform: z.array(z.number().min(0).max(1)).max(40).optional(),
  })
  .strict();

export const createMemoryBodySchema = z.discriminatedUnion('kind', [doodleSchema, snapSchema]);

/** The purpose is chosen from the snap pair server-side; the phone only declares the file it is about to upload. */
export const snapUploadBodySchema = z
  .object({
    contentType: z.string().trim().min(3).max(100),
    sizeBytes: z.number().int().min(1).max(MAX_AUDIO_BYTES),
    purpose: z.enum(['snap-photo', 'chat-photo', 'voice-note', 'capsule-video']).optional(),
  })
  .strict();

export const joinHomeBodySchema = z
  .object({
    code: z.string().trim().regex(INVITE_CODE_PATTERN, 'code must look like K7P-92X'),
  })
  .strict();

export const distanceBodySchema = z
  .object({
    together: z.boolean(),
    kilometers: z.number().int().min(0).max(KILOMETER_MAX).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.together && value.kilometers === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['kilometers'],
        message: 'kilometers is required when apart',
      });
    }
  });

export const moodBodySchema = z
  .object({
    emoji: z.string().min(1).max(16),
    label: z.string().trim().min(1).max(20),
    note: z.string().trim().max(NOTE_MAX_LENGTH).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!isMoodPair(value.emoji, value.label)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['emoji'],
        message: 'Mood must be one of Miss u, Busy, Sleepy, or Eating',
      });
    }
  });

export const reactionBodySchema = z
  .object({
    emoji: z
      .string()
      .trim()
      .min(1)
      .max(REACTION_EMOJI_MAX_LENGTH)
      .refine(isReactionEmoji, 'Reaction must be an emoji'),
  })
  .strict();

export const memoryParamsSchema = z
  .object({
    memoryId: z.string().uuid(),
  })
  .strict();

export const listMemoriesQuerySchema = z
  .object({
    kind: z.enum(['doodle', 'snap', 'qa', 'mood']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const answerBodySchema = z
  .object({
    answer: z.string().trim().min(1).max(ANSWER_MAX_LENGTH),
  })
  .strict();

export const meetupBodySchema = z
  .object({
    title: z.string().trim().min(1).max(MEETUP_TITLE_MAX_LENGTH),
    meetupAt: z.string().refine((value) => {
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) {
        return false;
      }
      const time = Date.parse(value);
      return !Number.isNaN(time) && time >= Date.now() - 1_000;
    }, 'meetupAt must be a present or future UTC timestamp'),
  })
  .strict();

export const milestoneBodySchema = z
  .object({
    label: z.string().trim().min(1).max(MILESTONE_MAX_LENGTH),
  })
  .strict();

const coordinateFields = {
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).optional(),
};

/** REST body for reporting the caller's own position. */
export const locationBodySchema = z.object(coordinateFields).strict();

/**
 * Socket payload for `location:update`. The client-supplied timestamp is
 * accepted for shape compatibility but never trusted — the server stamps its
 * own receive time. Extra fields are tolerated for forward compatibility.
 */
export const locationUpdatePayloadSchema = z.object({
  ...coordinateFields,
  timestamp: z.string().optional(),
});

const batteryFields = {
  level: z.number().int().min(0).max(100),
  isCharging: z.boolean(),
};

/** REST body for reporting the caller's own battery level. */
export const batteryBodySchema = z.object(batteryFields).strict();

/** Socket payload for `battery:update`. */
export const batteryUpdatePayloadSchema = z.object(batteryFields);

/** REST body for adding one of the caller's own roulette ideas. */
export const decisionTitleBodySchema = z
  .object({ title: z.string().trim().min(1).max(120) })
  .strict();

/** REST body for opening a spin/reset ask. */
export const decisionAskBodySchema = z.object({ kind: z.enum(['spin', 'reset']) }).strict();

/** REST body for picking the watch-party platform and show name (title may be empty). */
export const watchShowBodySchema = z
  .object({
    platform: z.enum(['Netflix', 'JioHotstar', 'YouTube', 'Prime']),
    title: z.string().trim().max(120),
  })
  .strict();

/** REST body for marking the caller ready (or not) for the watch party. */
export const watchReadyBodySchema = z.object({ ready: z.boolean() }).strict();

/** REST body for locking in a trivia pick: an option index of the current question. */
export const triviaAnswerBodySchema = z
  .object({ optionIndex: z.number().int().min(0).max(3) })
  .strict();

/** REST body for dealing a trivia round in one mode, optionally one category. */
export const triviaStartBodySchema = z.preprocess(
  (value) => value ?? {},
  z
    .object({
      mode: z.enum(['daily', 'battle', 'memory', 'category']).optional(),
      category: z.string().trim().max(48).optional(),
    })
    .strict(),
);

/** REST body for a couple's private trivia question. */
export const triviaQuestionBodySchema = z
  .object({
    prompt: z.string().trim().min(4).max(180),
    options: z.array(z.string().trim().min(1).max(80)).length(4),
  })
  .strict();

/** REST body for starting a telepathy round. */
export const telepathyStartBodySchema = z.preprocess(
  (value) => value ?? {},
  z
    .object({
      mode: z.enum(['daily', 'deep', 'fun']).optional(),
      category: z.enum(['romance', 'fun', 'everyday', 'future', 'memories', 'deep']).optional(),
    })
    .strict(),
);

/** REST body for locking in a telepathy choice: one of the four answers. */
export const telepathySubmitBodySchema = z
  .object({ choice: z.number().int().min(0).max(3) })
  .strict();

/** REST body for scratch-off progress and reveal: the rubbed percent. */
export const scratchPercentBodySchema = z
  .object({
    percent: z.number().int().min(0).max(100),
    cells: z.array(z.number().int().min(0).max(431)).max(432).optional(),
  })
  .strict();

/** REST body for picking the scratch-off foil colour. */
export const scratchFoilBodySchema = z
  .object({ foilTheme: z.enum(['gold', 'silver', 'rose']) })
  .strict();

/** REST body for a partner-created scratch card. */
export const scratchCustomBodySchema = z
  .object({
    message: z.string(),
    category: z.enum(['Sweet Notes', 'Little Dates', 'At-Home Treats']),
    foilTheme: z.enum(['gold', 'silver', 'rose']),
  })
  .strict();

/** REST body for an occasion scratch card. */
export const scratchOccasionBodySchema = z
  .object({
    occasion: z.enum(['anniversary', 'valentine', 'birthday', 'milestone', 'memory']),
  })
  .strict();

/** REST body for saving the caller's scratch-off birthday as MM-DD. */
export const scratchBirthdayBodySchema = z
  .object({
    monthDay: z.string().regex(/^\d{2}-\d{2}$/),
  })
  .strict();

/** Optional theme when opening a split-snap round (preset id or custom wording). */
export const splitSnapStartBodySchema = z
  .object({
    themeId: z
      .enum([
        'smile',
        'currentView',
        'eating',
        'remindsUs',
        'sky',
        'hands',
        'morning',
        'togetherThing',
        'custom',
      ])
      .optional(),
    customTheme: z.string().trim().min(3).max(80).optional(),
  })
  .strict();

/** REST body for posting a split-snap: one uploaded photo and the camera used. */
export const splitSnapSubmitBodySchema = z
  .object({
    mediaKey: z.string().trim().min(8).max(512),
    camera: z.enum(['front', 'back']),
  })
  .strict();

export const splitSnapMemoryParamsSchema = z.object({
  memoryId: z.string().uuid(),
});

export const splitSnapVaultBodySchema = z
  .object({
    saved: z.boolean(),
  })
  .strict();

const codrawPointSchema = z
  .object({
    x: z.number().min(0).max(COORDINATE_MAX),
    y: z.number().min(0).max(COORDINATE_MAX),
  })
  .strict();

const codrawStrokeSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'color must be #RRGGBB'),
    width: z.union([
      z.literal(DOODLE_WIDTHS[0]),
      z.literal(DOODLE_WIDTHS[1]),
      z.literal(DOODLE_WIDTHS[2]),
    ]),
    points: z.array(codrawPointSchema).min(1).max(DOODLE_MAX_POINTS),
  })
  .strict();

/** REST body for committing one finished co-draw stroke. */
export const codrawStrokeBodySchema = z.object({ stroke: codrawStrokeSchema }).strict();

/** Socket payload for an in-progress co-draw stroke. */
export const codrawLivePayloadSchema = z
  .object({
    id: z.string().trim().min(1).max(64),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'color must be #RRGGBB'),
    width: z.union([
      z.literal(DOODLE_WIDTHS[0]),
      z.literal(DOODLE_WIDTHS[1]),
      z.literal(DOODLE_WIDTHS[2]),
    ]),
    points: z.array(codrawPointSchema).min(1).max(80),
  })
  .strict();

/** Socket payload for `walkie:signal`: one WebRTC negotiation message to relay to the partner. */
export const walkieSignalPayloadSchema = z.union([
  z.object({ type: z.literal('offer'), sdp: z.string().min(1).max(20_000) }).strict(),
  z.object({ type: z.literal('answer'), sdp: z.string().min(1).max(20_000) }).strict(),
  z
    .object({
      type: z.literal('candidate'),
      candidate: z
        .object({
          candidate: z.string().max(1_000),
          sdpMid: z.string().nullable().optional(),
          sdpMLineIndex: z.number().int().nullable().optional(),
          usernameFragment: z.string().optional(),
        })
        .strict()
        .nullable(),
    })
    .strict(),
]);

export const decisionIdeaParamsSchema = z.object({
  ideaId: z.string().uuid(),
});

export const decisionHistoryQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(50).optional(),
    cursor: z.string().trim().min(3).max(80).optional(),
  })
  .strict();

/** REST body for sealing a time capsule (letter text or a photo key). */
export const capsuleCreateBodySchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    body: z.string().trim().max(4000).optional(),
    mediaType: z.enum(['letter', 'photo', 'video']),
    mediaKey: z.string().trim().min(1).max(512).optional(),
    unlockAt: z.string().datetime(),
  })
  .strict();

export const capsuleParamsSchema = z.object({
  capsuleId: z.string().uuid(),
});

const wishWriteFields = {
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  category: z.enum(['places', 'experiences', 'things', 'future']),
  ownership: z.enum(['me', 'partner', 'both']).optional(),
  visibility: z.enum(['private', 'shared', 'secret']).optional(),
  priority: z.enum(['someday', 'soon', 'must']).optional(),
  targetDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  estimatedBudget: z.number().int().min(0).max(10_000_000).optional(),
  currency: z.string().trim().max(8).optional(),
  location: z.string().trim().max(120).optional(),
  personalNote: z.string().trim().max(280).optional(),
  coverKey: z.string().trim().min(1).max(512).optional(),
  mediaKeys: z.array(z.string().trim().min(1).max(512)).max(6).optional(),
};

export const wishCreateBodySchema = z.object(wishWriteFields).strict();

export const wishUpdateBodySchema = z
  .object({
    title: wishWriteFields.title.optional(),
    description: wishWriteFields.description,
    category: wishWriteFields.category.optional(),
    ownership: wishWriteFields.ownership,
    visibility: wishWriteFields.visibility,
    priority: wishWriteFields.priority,
    targetDate: wishWriteFields.targetDate,
    estimatedBudget: wishWriteFields.estimatedBudget,
    currency: wishWriteFields.currency,
    location: wishWriteFields.location,
    personalNote: wishWriteFields.personalNote,
    coverKey: wishWriteFields.coverKey,
    mediaKeys: wishWriteFields.mediaKeys,
  })
  .strict();

export const wishParamsSchema = z.object({
  wishId: z.string().uuid(),
});

export const wishCommentParamsSchema = z.object({
  wishId: z.string().uuid(),
  commentId: z.string().uuid(),
});

export const wishMatchParamsSchema = z.object({
  matchId: z.string().uuid(),
});

export const wishStatusBodySchema = z
  .object({
    status: z.enum(['dreamed', 'planning', 'in_progress', 'completed']),
  })
  .strict();

export const wishReactionBodySchema = z
  .object({
    reaction: z.enum(['love', 'emotional', 'excited', 'want', 'dreamy']),
  })
  .strict();

export const wishCommentBodySchema = z
  .object({
    body: z.string().trim().min(1).max(280),
  })
  .strict();

export const wishSurpriseBodySchema = z
  .object({
    status: z.enum(['planning', 'purchased', 'ready']).optional(),
  })
  .strict();

export const wishCompleteBodySchema = z
  .object({
    mediaKey: z.string().trim().min(1).max(512).optional(),
    note: z.string().trim().max(280).optional(),
  })
  .strict();

export const wishPlanBodySchema = z
  .object({
    meetupAt: z.string().datetime(),
  })
  .strict();

export const wishRandomQuerySchema = z.object({
  exclude: z.string().max(800).optional(),
});

const mapMediaItemSchema = z
  .object({
    mediaKey: z.string().trim().min(1).max(512),
    mediaType: z.enum(['photo', 'video']).optional(),
    capturedAt: z.string().datetime().optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    metadataAvailable: z.boolean().optional(),
  })
  .strict();

const mapMemoryWriteFields = {
  title: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).optional(),
  visibility: z.enum(['private', 'partner', 'shared']).optional(),
  memoryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  capturedAt: z.string().datetime().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  altitude: z.number().optional(),
  placeName: z.string().trim().max(120).optional(),
  formattedAddress: z.string().trim().max(240).optional(),
  city: z.string().trim().max(80).optional(),
  region: z.string().trim().max(80).optional(),
  country: z.string().trim().max(80).optional(),
  locationSource: z
    .enum(['photo_exif', 'manual_selection', 'current_location', 'imported'])
    .optional(),
  collection: z.string().trim().max(80).optional(),
  media: z.array(mapMediaItemSchema).max(8).optional(),
  voiceMediaKey: z.string().trim().min(1).max(512).optional(),
  voiceDurationMs: z.number().int().min(0).max(600_000).optional(),
};

export const mapMemoryCreateBodySchema = z.object(mapMemoryWriteFields).strict();

export const mapMemoryUpdateBodySchema = z
  .object({
    title: mapMemoryWriteFields.title.optional(),
    description: mapMemoryWriteFields.description,
    visibility: mapMemoryWriteFields.visibility,
    memoryDate: mapMemoryWriteFields.memoryDate,
    capturedAt: mapMemoryWriteFields.capturedAt,
    latitude: mapMemoryWriteFields.latitude,
    longitude: mapMemoryWriteFields.longitude,
    altitude: mapMemoryWriteFields.altitude,
    placeName: mapMemoryWriteFields.placeName,
    formattedAddress: mapMemoryWriteFields.formattedAddress,
    city: mapMemoryWriteFields.city,
    region: mapMemoryWriteFields.region,
    country: mapMemoryWriteFields.country,
    locationSource: mapMemoryWriteFields.locationSource,
    collection: mapMemoryWriteFields.collection,
    media: mapMemoryWriteFields.media,
  })
  .strict();

export const mapMemoryMediaBodySchema = z
  .object({
    media: z.array(mapMediaItemSchema).min(1).max(8),
  })
  .strict();

export const mapMemoryParamsSchema = z.object({
  memoryId: z.string().uuid(),
});

export const mapJourneyParamsSchema = z.object({
  journeyId: z.string().uuid(),
});

export const mapMemoryQuerySchema = z.object({
  filter: z.enum(['all', 'mine', 'partner', 'ours']).optional(),
  north: z.coerce.number().min(-90).max(90).optional(),
  south: z.coerce.number().min(-90).max(90).optional(),
  east: z.coerce.number().min(-180).max(180).optional(),
  west: z.coerce.number().min(-180).max(180).optional(),
});

export const mapTimelineQuerySchema = z.object({
  filter: z.enum(['all', 'mine', 'partner', 'ours']).optional(),
});

export const mapReliveQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const mapPlaceSearchQuerySchema = z.object({
  q: z.string().trim().min(2).max(80),
});

export const mapPlaceReverseQuerySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

export const mapJourneyWriteBodySchema = z
  .object({
    title: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500).optional(),
    memoryIds: z.array(z.string().uuid()).max(40).optional(),
  })
  .strict();

export const mapJourneyUpdateBodySchema = z
  .object({
    title: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    memoryIds: z.array(z.string().uuid()).max(40).optional(),
  })
  .strict();

export const mapPrefsBodySchema = z
  .object({
    nearbyReminders: z.boolean(),
  })
  .strict();

/** REST body for saving a special moment (preset or custom occasion). */
export const momentCreateBodySchema = z
  .object({
    emoji: z.string().trim().min(1).max(32),
    title: z.string().trim().min(1).max(120),
    note: z.string().trim().max(2000).optional(),
    occasionRef: z.string().trim().min(1).max(64),
    occasionLabel: z.string().trim().min(1).max(80),
    occurredAt: z.string().datetime(),
    mediaType: z.enum(['photo', 'video']).optional(),
    mediaKey: z.string().trim().min(1).max(512).optional(),
    category: z
      .enum(['first', 'celebration', 'little', 'adventure', 'loveNote', 'unexpected'])
      .optional(),
    template: z.enum(['polaroid', 'vintage', 'dreamy']).optional(),
    locationName: z.string().trim().max(160).optional(),
    latitude: z.number().min(-90).max(90).nullable().optional(),
    longitude: z.number().min(-180).max(180).nullable().optional(),
    capturedAt: z.string().datetime().nullable().optional(),
    locationSource: z
      .enum(['photo_exif', 'manual_selection', 'current_location'])
      .nullable()
      .optional(),
    stickers: z.array(z.string().trim().min(1).max(32)).max(6).optional(),
    media: z
      .array(
        z
          .object({
            mediaKey: z.string().trim().min(1).max(512),
            mediaType: z.enum(['photo', 'video']),
            capturedAt: z.string().datetime().nullable().optional(),
            latitude: z.number().min(-90).max(90).nullable().optional(),
            longitude: z.number().min(-180).max(180).nullable().optional(),
          })
          .strict(),
      )
      .max(8)
      .optional(),
  })
  .strict();

/** REST body for the caller's favourite / reaction / comment; null clears. */
export const momentResponseBodySchema = z
  .object({
    favorite: z.boolean().optional(),
    reaction: z.string().trim().max(32).nullable().optional(),
    comment: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'Nothing to update',
  });

export type MomentResponseBody = z.infer<typeof momentResponseBodySchema>;

/** REST body for creating a couple-made occasion type. */
export const customOccasionBodySchema = z
  .object({
    emoji: z.string().trim().min(1).max(32),
    label: z.string().trim().min(1).max(40),
  })
  .strict();

export const momentParamsSchema = z.object({
  momentId: z.string().uuid(),
});

export const customOccasionParamsSchema = z.object({
  occasionId: z.string().uuid(),
});

export type CreateMemoryBody = z.infer<typeof createMemoryBodySchema>;
export type SnapUploadBody = z.infer<typeof snapUploadBodySchema>;
export type JoinHomeBody = z.infer<typeof joinHomeBodySchema>;
export type DistanceBody = z.infer<typeof distanceBodySchema>;
export type MoodBody = z.infer<typeof moodBodySchema>;
export type ReactionBody = z.infer<typeof reactionBodySchema>;
export type MemoryParams = z.infer<typeof memoryParamsSchema>;
export type ListMemoriesQuery = z.infer<typeof listMemoriesQuerySchema>;
export type AnswerBody = z.infer<typeof answerBodySchema>;
export type MeetupBody = z.infer<typeof meetupBodySchema>;
export type MilestoneBody = z.infer<typeof milestoneBodySchema>;
export type LocationBody = z.infer<typeof locationBodySchema>;
export type LocationUpdatePayload = z.infer<typeof locationUpdatePayloadSchema>;
export type BatteryBody = z.infer<typeof batteryBodySchema>;
export type DecisionTitleBody = z.infer<typeof decisionTitleBodySchema>;
export type DecisionAskBody = z.infer<typeof decisionAskBodySchema>;
export type DecisionIdeaParams = z.infer<typeof decisionIdeaParamsSchema>;
export type DecisionHistoryQuery = z.infer<typeof decisionHistoryQuerySchema>;
export type WatchShowBody = z.infer<typeof watchShowBodySchema>;
export type WatchReadyBody = z.infer<typeof watchReadyBodySchema>;
export type TriviaAnswerBody = z.infer<typeof triviaAnswerBodySchema>;
export type TriviaStartBody = z.infer<typeof triviaStartBodySchema>;
export type TriviaQuestionBody = z.infer<typeof triviaQuestionBodySchema>;
export type TelepathyStartBody = z.infer<typeof telepathyStartBodySchema>;
export type TelepathySubmitBody = z.infer<typeof telepathySubmitBodySchema>;
export type ScratchPercentBody = z.infer<typeof scratchPercentBodySchema>;
export type ScratchFoilBody = z.infer<typeof scratchFoilBodySchema>;
export type ScratchCustomBody = z.infer<typeof scratchCustomBodySchema>;
export type ScratchOccasionBody = z.infer<typeof scratchOccasionBodySchema>;
export type ScratchBirthdayBody = z.infer<typeof scratchBirthdayBodySchema>;
export type SplitSnapStartBody = z.infer<typeof splitSnapStartBodySchema>;
export type SplitSnapSubmitBody = z.infer<typeof splitSnapSubmitBodySchema>;
export type SplitSnapMemoryParams = z.infer<typeof splitSnapMemoryParamsSchema>;
export type SplitSnapVaultBody = z.infer<typeof splitSnapVaultBodySchema>;
export type CodrawStrokeBody = z.infer<typeof codrawStrokeBodySchema>;
export type WalkieSignalBody = z.infer<typeof walkieSignalPayloadSchema>;
export type CapsuleCreateBody = z.infer<typeof capsuleCreateBodySchema>;
export type CapsuleParams = z.infer<typeof capsuleParamsSchema>;
export type WishCreateBody = z.infer<typeof wishCreateBodySchema>;
export type WishUpdateBody = z.infer<typeof wishUpdateBodySchema>;
export type WishParams = z.infer<typeof wishParamsSchema>;
export type WishCommentParams = z.infer<typeof wishCommentParamsSchema>;
export type WishMatchParams = z.infer<typeof wishMatchParamsSchema>;
export type WishStatusBody = z.infer<typeof wishStatusBodySchema>;
export type WishReactionBody = z.infer<typeof wishReactionBodySchema>;
export type WishCommentBody = z.infer<typeof wishCommentBodySchema>;
export type WishSurpriseBody = z.infer<typeof wishSurpriseBodySchema>;
export type WishCompleteBody = z.infer<typeof wishCompleteBodySchema>;
export type WishPlanBody = z.infer<typeof wishPlanBodySchema>;
export type WishRandomQuery = z.infer<typeof wishRandomQuerySchema>;
export type MapMemoryCreateBody = z.infer<typeof mapMemoryCreateBodySchema>;
export type MapMemoryUpdateBody = z.infer<typeof mapMemoryUpdateBodySchema>;
export type MapMemoryMediaBody = z.infer<typeof mapMemoryMediaBodySchema>;
export type MapMemoryParams = z.infer<typeof mapMemoryParamsSchema>;
export type MapJourneyParams = z.infer<typeof mapJourneyParamsSchema>;
export type MapMemoryQuery = z.infer<typeof mapMemoryQuerySchema>;
export type MapTimelineQuery = z.infer<typeof mapTimelineQuerySchema>;
export type MapReliveQuery = z.infer<typeof mapReliveQuerySchema>;
export type MapPlaceSearchQuery = z.infer<typeof mapPlaceSearchQuerySchema>;
export type MapPlaceReverseQuery = z.infer<typeof mapPlaceReverseQuerySchema>;
export type MapJourneyWriteBody = z.infer<typeof mapJourneyWriteBodySchema>;
export type MapJourneyUpdateBody = z.infer<typeof mapJourneyUpdateBodySchema>;
export type MapPrefsBody = z.infer<typeof mapPrefsBodySchema>;
export type MomentCreateBody = z.infer<typeof momentCreateBodySchema>;
export type CustomOccasionBody = z.infer<typeof customOccasionBodySchema>;
export type MomentParams = z.infer<typeof momentParamsSchema>;
export type CustomOccasionParams = z.infer<typeof customOccasionParamsSchema>;

/** Socket payload for `haptic:send`. The recipient is derived server-side from the linked home. */
export const hapticSendPayloadSchema = z
  .object({
    pattern: z.enum([
      'heartbeat',
      'kiss',
      'hug',
      'miss_you',
      'love_you',
      'good_night',
      'gentle_touch',
      'reassurance',
    ]),
  })
  .strict();

export type HapticSendPayload = z.infer<typeof hapticSendPayloadSchema>;

const chatBodyText = z.string().trim().min(1).max(4000);

/** REST body for sending a chat message. The recipient is derived from the linked home. */
export const chatSendBodySchema = z
  .object({
    body: z.string().trim().max(4000).optional(),
    clientId: z.string().min(1).max(100).optional(),
    mediaKey: z.string().trim().min(1).max(512).optional(),
    mediaType: z.enum(['photo', 'voice']).optional(),
    voiceDurationMs: z.number().int().min(800).max(600_000).optional(),
  })
  .strict();
export type ChatSendBody = z.infer<typeof chatSendBodySchema>;

/** REST body for editing one of the caller's own messages. */
export const chatEditBodySchema = z.object({ body: chatBodyText }).strict();
export type ChatEditBody = z.infer<typeof chatEditBodySchema>;

/** REST body for marking partner messages read, optionally up to a message. */
export const chatReadBodySchema = z
  .object({ upToMessageId: z.string().uuid().optional() })
  .strict();
export type ChatReadBody = z.infer<typeof chatReadBodySchema>;

export const chatHistoryQuerySchema = z
  .object({
    before: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();
export type ChatHistoryQuery = z.infer<typeof chatHistoryQuerySchema>;

export const chatMessageParamsSchema = z.object({
  messageId: z.string().uuid(),
});
export type ChatMessageParams = z.infer<typeof chatMessageParamsSchema>;

/** Socket payload for `chat:send`. */
export const chatSendPayloadSchema = z.object({
  body: z.string().min(1).max(4000).optional(),
  clientId: z.string().min(1).max(100).optional(),
  mediaKey: z.string().min(1).max(512).optional(),
  mediaType: z.enum(['photo', 'voice']).optional(),
  voiceDurationMs: z.number().int().min(800).max(600_000).optional(),
});

/** Socket payload for `chat:mark-read`. */
export const chatMarkReadPayloadSchema = z.object({
  upToMessageId: z.string().uuid().optional(),
});

/** Socket payload for `chat:edit`. */
export const chatEditPayloadSchema = z.object({
  messageId: z.string().uuid(),
  body: z.string().min(1).max(4000),
});

/** Socket payload for `chat:delete`. */
export const chatDeletePayloadSchema = z.object({
  messageId: z.string().uuid(),
});

/** Socket payload for `chat:typing`. Ephemeral — forwarded, never stored. */
export const chatTypingPayloadSchema = z.object({
  isTyping: z.boolean(),
});
