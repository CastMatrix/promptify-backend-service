import { DomainException } from '@/shared/domain/domain-exception';

export type CapsuleMediaType = 'letter' | 'photo' | 'video';

/**
 * One sealed letter or photo. Content stays hidden from the other member
 * until `unlockAt`; the author may re-read their own capsule at any time.
 * `openedAt` stamps the first real opening after the unlock moment.
 */
export interface TimeCapsuleRecord {
  id: string;
  homeId: string;
  /** The member who sealed the capsule. */
  authorUserId: string;
  title: string;
  body: string | null;
  mediaKey: string | null;
  mediaType: CapsuleMediaType;
  unlockAt: Date;
  openedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const CAPSULE_TITLE_MAX_LENGTH = 120;
export const CAPSULE_BODY_MAX_LENGTH = 4000;
export const CAPSULE_MEDIA_KEY_MAX_LENGTH = 512;

export interface CapsuleInput {
  title: unknown;
  body?: unknown;
  mediaType: unknown;
  mediaKey?: unknown;
  unlockAt: unknown;
}

export interface NormalizedCapsuleInput {
  title: string;
  body: string | null;
  mediaType: CapsuleMediaType;
  mediaKey: string | null;
  unlockAt: Date;
}

function parseUnlockAt(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/** Validates a sealing request against `now`; returns the normalized pieces. */
export function assertValidCapsule(
  input: CapsuleInput,
  now: Date,
): NormalizedCapsuleInput {
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > CAPSULE_TITLE_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_CAPSULE_TITLE',
      `Capsule title must be between 1 and ${CAPSULE_TITLE_MAX_LENGTH} characters`,
    );
  }
  if (
    input.mediaType !== 'letter' &&
    input.mediaType !== 'photo' &&
    input.mediaType !== 'video'
  ) {
    throw new DomainException(
      'INVALID_CAPSULE_MEDIA',
      'Capsule media must be a letter, a photo or a video',
    );
  }
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  if (body.length > CAPSULE_BODY_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_CAPSULE_BODY',
      `Capsule text must be at most ${CAPSULE_BODY_MAX_LENGTH} characters`,
    );
  }
  const unlockAt = parseUnlockAt(input.unlockAt);
  if (!unlockAt || unlockAt.getTime() <= now.getTime()) {
    throw new DomainException(
      'INVALID_CAPSULE_UNLOCK',
      'Capsule unlock date must be in the future',
    );
  }
  if (input.mediaType === 'letter') {
    if (!body) {
      throw new DomainException(
        'INVALID_CAPSULE_BODY',
        'A letter capsule needs some words inside',
      );
    }
    return { title, body, mediaType: 'letter', mediaKey: null, unlockAt };
  }
  const mediaKey =
    typeof input.mediaKey === 'string' ? input.mediaKey.trim() : '';
  if (!mediaKey || mediaKey.length > CAPSULE_MEDIA_KEY_MAX_LENGTH) {
    throw new DomainException(
      'INVALID_CAPSULE_MEDIA',
      input.mediaType === 'video'
        ? 'A video capsule needs a video attached'
        : 'A photo capsule needs a photo attached',
    );
  }
  return {
    title,
    body: body || null,
    mediaType: input.mediaType,
    mediaKey,
    unlockAt,
  };
}
