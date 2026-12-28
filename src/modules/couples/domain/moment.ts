import { DomainException } from '@/shared/domain/domain-exception';

export type MomentMediaType = 'photo' | 'video';

export const MOMENT_CATEGORIES = [
  'first',
  'celebration',
  'little',
  'adventure',
  'loveNote',
  'unexpected',
] as const;
export type MomentCategory = (typeof MOMENT_CATEGORIES)[number];

export const MOMENT_TEMPLATES = ['polaroid', 'vintage', 'dreamy'] as const;
export type MomentTemplate = (typeof MOMENT_TEMPLATES)[number];

export interface MomentMediaItem {
  mediaKey: string;
  mediaType: MomentMediaType;
}

/** One partner's own favourite, reaction and comment on a moment. */
export interface MomentResponseRecord {
  momentId: string;
  userId: string;
  favorite: boolean;
  reaction: string | null;
  comment: string | null;
}

/** Omitted fields stay as they are; null clears a reaction or comment. */
export interface MomentResponsePatch {
  favorite?: boolean;
  reaction?: string | null;
  comment?: string | null;
}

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
  /** Null on moments saved before categories and templates existed. */
  category: MomentCategory | null;
  template: MomentTemplate | null;
  locationName: string | null;
  stickers: string[];
  /** Every attachment in order; empty on moments that only have mediaKey. */
  gallery: MomentMediaItem[];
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
export const MOMENT_LOCATION_MAX_LENGTH = 160;
export const MOMENT_MAX_MEDIA = 8;
export const MOMENT_MAX_STICKERS = 6;
export const MOMENT_COMMENT_MAX_LENGTH = 500;

export interface MomentInput {
  emoji: string;
  title: string;
  note?: string;
  occasionRef: string;
  occasionLabel: string;
  occurredAt: string | Date;
  mediaType?: MomentMediaType | string;
  mediaKey?: string;
  category?: string;
  template?: string;
  locationName?: string;
  stickers?: string[];
  /** Full gallery; when present it replaces mediaType / mediaKey. */
  media?: { mediaKey: string; mediaType: string }[];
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
  category: MomentCategory | null;
  template: MomentTemplate | null;
  locationName: string | null;
  stickers: string[];
  gallery: MomentMediaItem[];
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

function oneOf<T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  code: string,
  what: string,
): T | null {
  const text = trimmed(value);
  if (!text) {
    return null;
  }
  const match = allowed.find((option) => option === text);
  if (!match) {
    throw new DomainException(code, `Moment ${what} is not one we know`);
  }
  return match;
}

function readGallery(media: { mediaKey: string; mediaType: string }[]): MomentMediaItem[] {
  if (media.length > MOMENT_MAX_MEDIA) {
    throw new DomainException(
      'INVALID_MOMENT_MEDIA',
      `A moment can hold up to ${MOMENT_MAX_MEDIA} photos and videos`,
    );
  }
  return media.map((item) => {
    const mediaKey = trimmed(item.mediaKey);
    if (
      !mediaKey ||
      mediaKey.length > MOMENT_MEDIA_KEY_MAX_LENGTH ||
      (item.mediaType !== 'photo' && item.mediaType !== 'video')
    ) {
      throw new DomainException(
        'INVALID_MOMENT_MEDIA',
        'Moment media must be a photo or a video',
      );
    }
    return { mediaKey, mediaType: item.mediaType };
  });
}

/** Validates one partner's favourite / reaction / comment change. */
export function assertValidMomentResponse(input: MomentResponsePatch): MomentResponsePatch {
  const patch: MomentResponsePatch = {};
  if (input.favorite !== undefined) {
    patch.favorite = input.favorite;
  }
  if (input.reaction !== undefined) {
    const reaction = trimmed(input.reaction);
    if (reaction.length > MOMENT_EMOJI_MAX_LENGTH) {
      throw new DomainException('INVALID_MOMENT_REACTION', 'Moment reaction is too long');
    }
    patch.reaction = reaction || null;
  }
  if (input.comment !== undefined) {
    const comment = trimmed(input.comment);
    if (comment.length > MOMENT_COMMENT_MAX_LENGTH) {
      throw new DomainException(
        'INVALID_MOMENT_COMMENT',
        `Moment comment must be at most ${MOMENT_COMMENT_MAX_LENGTH} characters`,
      );
    }
    patch.comment = comment || null;
  }
  return patch;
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

  const locationName = trimmed(input.locationName);
  if (locationName.length > MOMENT_LOCATION_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_MOMENT_LOCATION',
      `Moment location must be at most ${MOMENT_LOCATION_MAX_LENGTH} characters`,
    );
  }
  const stickers = (input.stickers ?? []).map(trimmed).filter(Boolean);
  if (
    stickers.length > MOMENT_MAX_STICKERS ||
    stickers.some((sticker) => sticker.length > MOMENT_EMOJI_MAX_LENGTH)
  ) {
    throw new DomainException(
      'INVALID_MOMENT_STICKERS',
      `A moment can hold up to ${MOMENT_MAX_STICKERS} stickers`,
    );
  }
  const styling = {
    category: oneOf(
      input.category,
      MOMENT_CATEGORIES,
      'INVALID_MOMENT_CATEGORY',
      'category',
    ),
    template: oneOf(
      input.template,
      MOMENT_TEMPLATES,
      'INVALID_MOMENT_TEMPLATE',
      'template',
    ),
    locationName: locationName || null,
    stickers,
  };

  if (input.media && input.media.length > 0) {
    const gallery = readGallery(input.media);
    // The first attachment doubles as the cover older app versions read.
    return {
      emoji,
      title,
      note: note || null,
      occasionRef,
      occasionLabel,
      occurredAt,
      mediaKey: gallery[0]?.mediaKey ?? null,
      mediaType: gallery[0]?.mediaType ?? null,
      ...styling,
      gallery,
    };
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
      ...styling,
      gallery: [],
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
    ...styling,
    gallery: [{ mediaKey, mediaType: input.mediaType }],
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
