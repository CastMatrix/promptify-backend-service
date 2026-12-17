import { z } from 'zod';
import {
  LABEL_COLOR_PATTERN,
  LABEL_TEXT_MAX,
  MAX_AUDIO_BYTES,
  MAX_TRACK_DURATION_MS,
  MAX_VIDEO_BYTES,
  REVEAL_MESSAGE_MAX,
  TITLE_MAX,
  TRACK_TITLE_MAX,
} from '@/modules/vinyl/domain/rules';
import type { PlaybackAction, PlaybackCommand } from '@/modules/vinyl/domain/playback';

const mediaKey = z.string().trim().min(1).max(200);
const side = z.enum(['A', 'B']);
const position = z.number().int().min(0).max(MAX_TRACK_DURATION_MS);

export const uploadBodySchema = z
  .object({
    purpose: z.enum([
      'track-audio',
      'cover-photo',
      'reveal-photo',
      'avatar-photo',
      'capsule-video',
    ]),
    contentType: z.string().trim().min(3).max(100),
    sizeBytes: z.number().int().min(1).max(MAX_VIDEO_BYTES),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.purpose !== 'capsule-video' && value.sizeBytes > MAX_AUDIO_BYTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['sizeBytes'],
        message: 'File is too large for this upload type',
      });
    }
  });

const recordFields = {
  title: z.string().trim().min(1).max(TITLE_MAX),
  labelColor: z.string().regex(LABEL_COLOR_PATTERN, 'labelColor must be #RRGGBB'),
  labelText: z.string().trim().max(LABEL_TEXT_MAX).nullable(),
  coverPhotoKey: mediaKey.nullable(),
  revealMessage: z.string().trim().max(REVEAL_MESSAGE_MAX).nullable(),
  revealPhotoKey: mediaKey.nullable(),
};

export const createRecordBodySchema = z
  .object({
    title: recordFields.title,
    labelColor: recordFields.labelColor,
    labelText: recordFields.labelText.optional(),
    coverPhotoKey: recordFields.coverPhotoKey.optional(),
    revealMessage: recordFields.revealMessage.optional(),
    revealPhotoKey: recordFields.revealPhotoKey.optional(),
  })
  .strict();

export const updateRecordBodySchema = z
  .object({
    title: recordFields.title.optional(),
    labelColor: recordFields.labelColor.optional(),
    labelText: recordFields.labelText.optional(),
    coverPhotoKey: recordFields.coverPhotoKey.optional(),
    revealMessage: recordFields.revealMessage.optional(),
    revealPhotoKey: recordFields.revealPhotoKey.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field to update');

export const listRecordsQuerySchema = z
  .object({
    box: z.enum(['received', 'sent', 'all']).default('all'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();

export const recordParamsSchema = z.object({ recordId: z.string().uuid() }).strict();

export const trackParamsSchema = z
  .object({ recordId: z.string().uuid(), trackId: z.string().uuid() })
  .strict();

export const addTrackBodySchema = z
  .object({
    side,
    title: z.string().trim().min(1).max(TRACK_TITLE_MAX),
    audioKey: mediaKey,
    durationMs: z.number().int().min(1000).max(MAX_TRACK_DURATION_MS),
  })
  .strict();

const recordId = z.string().uuid();

/** Socket payloads for each turntable action. The event name supplies the command type. */
const commandSchemas = {
  play: z
    .object({ recordId, side, trackId: z.string().uuid(), positionMs: position.default(0) })
    .strict(),
  pause: z.object({ recordId }).strict(),
  resume: z.object({ recordId }).strict(),
  seek: z.object({ recordId, positionMs: position }).strict(),
  track: z.object({ recordId, trackId: z.string().uuid() }).strict(),
  side: z.object({ recordId, side }).strict(),
  stop: z.object({ recordId }).strict(),
} as const;

export function parsePlaybackCommand(type: PlaybackAction, payload: unknown): PlaybackCommand {
  const body = commandSchemas[type].parse(payload);
  return { type, ...body } as PlaybackCommand;
}

export const listeningPayloadSchema = z.object({ recordId: z.string().uuid().nullable() }).strict();

export type UploadBody = z.infer<typeof uploadBodySchema>;
export type CreateRecordBody = z.infer<typeof createRecordBodySchema>;
export type UpdateRecordBody = z.infer<typeof updateRecordBodySchema>;
export type ListRecordsQuery = z.infer<typeof listRecordsQuerySchema>;
export type RecordParams = z.infer<typeof recordParamsSchema>;
export type TrackParams = z.infer<typeof trackParamsSchema>;
export type AddTrackBody = z.infer<typeof addTrackBodySchema>;
