import { DomainException } from '@/shared/domain/domain-exception';

export type MomentMediaType = 'photo' | 'video';

/** One keepsake moment saved by one partner, shared with the other. */
export interface SpecialMomentRecord {
  id: string;
  homeId: string;
  authorUserId: string;
  emoji: string;
  title: string;
  note: string | null;
  /** Preset occasion key ('anniversary', 'first', ...) or a custom occasion id. */
  occasionRef: string;
  /** Label snapshot taken when saved, so old moments survive occasion edits. */
  occasionLabel: string;
  occurredAt: Date;
  mediaKey: string | null;
  mediaType: MomentMediaType | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A couple-made occasion type (own emoji + name) usable when saving moments. */
export interface CustomOccasionRecord {
  id: string;
  homeId: string;
  createdByUserId: string;
  emoji: string;
  label: string;
  createdAt: Date;
  updatedAt: Date;
}

export const MOMENT_TITLE_MAX_LENGTH = 120;
export const MOMENT_NOTE_MAX_LENGTH = 2000;
export const MOMENT_EMOJI_MAX_LENGTH = 32;
export const OCCASION_REF_MAX_LENGTH = 64;
export const OCCASION_LABEL_MAX_LENGTH = 80;
export const CUSTOM_OCCASION_LABEL_MAX_LENGTH = 40;
export const MOMENT_MEDIA_KEY_MAX_LENGTH = 512;

export interface MomentInput {
  emoji: string;
  title: string;
  note?: string;
  occasionRef: string;
  occasionLabel: string;
  occurredAt: string | Date;
  mediaType?: MomentMediaType | string;
  mediaKey?: string;
}

export interface NormalizedMomentInput {
  emoji: string;
  title: string;
  note: string | null;
  occasionRef: string;
  occasionLabel: string;
  occurredAt: Date;
  mediaKey: string | null;
  mediaType: MomentMediaType | null;
}

export interface CustomOccasionInput {
  emoji: string;
  label: string;
}

export interface NormalizedCustomOccasionInput {
  emoji: string;
  label: string;
}

function parseDate(value: string | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function trimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Validates a moment-saving request; moments remember the past, so future dates are refused. */
export function assertValidMoment(
  input: MomentInput,
  now: Date,
): NormalizedMomentInput {
  const emoji = trimmed(input.emoji);
  if (!emoji || emoji.length > MOMENT_EMOJI_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_MOMENT_EMOJI',
      `Moment emoji must be between 1 and ${MOMENT_EMOJI_MAX_LENGTH} characters`,
    );
  }
  const title = trimmed(input.title);
  if (!title || title.length > MOMENT_TITLE_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_MOMENT_TITLE',
      `Moment title must be between 1 and ${MOMENT_TITLE_MAX_LENGTH} characters`,
    );
  }
  const occasionRef = trimmed(input.occasionRef);
  if (!occasionRef || occasionRef.length > OCCASION_REF_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_MOMENT_OCCASION',
      `Moment occasion must be between 1 and ${OCCASION_REF_MAX_LENGTH} characters`,
    );
  }
  const occasionLabel = trimmed(input.occasionLabel);
  if (!occasionLabel || occasionLabel.length > OCCASION_LABEL_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_MOMENT_OCCASION',
      `Moment occasion label must be between 1 and ${OCCASION_LABEL_MAX_LENGTH} characters`,
    );
  }
  const note = trimmed(input.note);
  if (note.length > MOMENT_NOTE_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_MOMENT_NOTE',
      `Moment note must be at most ${MOMENT_NOTE_MAX_LENGTH} characters`,
    );
  }
  const occurredAt = parseDate(input.occurredAt);
  if (!occurredAt) {
    throw new DomainException('INVALID_MOMENT_DATE', 'Moment date is not valid');
  }
  // A day of slack covers phone clock skew; truly future moments are refused.
  if (occurredAt.getTime() > now.getTime() + 86_400_000) {
    throw new DomainException(
      'INVALID_MOMENT_DATE',
      'Moment date cannot be in the future',
    );
  }

  const mediaKey = trimmed(input.mediaKey);
  if (input.mediaType === undefined || input.mediaType === null || input.mediaType === '') {
    if (mediaKey) {
      throw new DomainException(
        'INVALID_MOMENT_MEDIA',
        'Moment media type is required when media is attached',
      );
    }
    return {
      emoji,
      title,
      note: note || null,
      occasionRef,
      occasionLabel,
      occurredAt,
      mediaKey: null,
      mediaType: null,
    };
  }
  if (input.mediaType !== 'photo' && input.mediaType !== 'video') {
    throw new DomainException(
      'INVALID_MOMENT_MEDIA',
      'Moment media must be a photo or a video',
    );
  }
  if (!mediaKey || mediaKey.length > MOMENT_MEDIA_KEY_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_MOMENT_MEDIA',
      input.mediaType === 'video'
        ? 'A video moment needs a video attached'
        : 'A photo moment needs a photo attached',
    );
  }
  return {
    emoji,
    title,
    note: note || null,
    occasionRef,
    occasionLabel,
    occurredAt,
    mediaKey,
    mediaType: input.mediaType,
  };
}

/** Validates a new custom occasion (own emoji + name). */
export function assertValidCustomOccasion(
  input: CustomOccasionInput,
): NormalizedCustomOccasionInput {
  const emoji = trimmed(input.emoji);
  if (!emoji || emoji.length > MOMENT_EMOJI_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_OCCASION_EMOJI',
      `Occasion emoji must be between 1 and ${MOMENT_EMOJI_MAX_LENGTH} characters`,
    );
  }
  const label = trimmed(input.label);
  if (!label || label.length > CUSTOM_OCCASION_LABEL_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_OCCASION_LABEL',
      `Occasion name must be between 1 and ${CUSTOM_OCCASION_LABEL_MAX_LENGTH} characters`,
    );
  }
  return { emoji, label };
}
