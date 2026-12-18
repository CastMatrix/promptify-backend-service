import { DomainException } from '@/shared/domain/domain-exception';

export const CHAT_RULES = {
  maxBodyLength: 4000,
  /** Voice attachments must be at least this long (shorter is a mis-tap). */
  voiceMinDurationMs: 800,
  voiceMaxDurationMs: 600_000,
  /** Messages stay editable for fifteen minutes after sending. */
  editWindowMs: 15 * 60_000,
  historyDefaultLimit: 50,
  historyMaxLimit: 100,
  /** Push previews stop here so a long message never floods a lock screen. */
  pushPreviewLength: 120,
} as const;

/** The attachment kinds a chat message can carry. */
export type ChatMediaType = 'photo' | 'voice';

export interface ConversationRecord {
  id: string;
  homeId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ChatMessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  /** Client-generated idempotency key; null for messages sent without one. */
  clientId: string | null;
  body: string;
  /** Storage key of the attached photo/voice upload; null for plain text. */
  mediaKey: string | null;
  mediaType: ChatMediaType | null;
  voiceDurationMs: number | null;
  /** Stamped when the partner phone was live at send time. */
  deliveredAt: Date | null;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageCursor {
  createdAt: Date;
  id: string;
}

export interface NormalizedChatMedia {
  mediaType: ChatMediaType | null;
  mediaKey: string | null;
  voiceDurationMs: number | null;
}

/**
 * Validates the attachment triple of a send request. No mediaType means a
 * plain text message (and stray media fields are rejected); a photo needs
 * an upload key, a voice note also needs a sane duration.
 */
export function normalizeChatMedia(input: {
  mediaType?: unknown;
  mediaKey?: unknown;
  voiceDurationMs?: unknown;
}): NormalizedChatMedia {
  const invalid = (message: string): never => {
    throw new DomainException('INVALID_CHAT_MEDIA', message);
  };
  if (input.mediaType === undefined || input.mediaType === null) {
    if (input.mediaKey !== undefined && input.mediaKey !== null) {
      invalid('mediaKey requires a mediaType');
    }
    if (input.voiceDurationMs !== undefined && input.voiceDurationMs !== null) {
      invalid('voiceDurationMs requires a voice mediaType');
    }
    return { mediaType: null, mediaKey: null, voiceDurationMs: null };
  }
  if (input.mediaType !== 'photo' && input.mediaType !== 'voice') {
    invalid("mediaType must be 'photo' or 'voice'");
  }
  const mediaType = input.mediaType as ChatMediaType;
  const mediaKey = typeof input.mediaKey === 'string' ? input.mediaKey.trim() : '';
  if (!mediaKey || mediaKey.length > 512) {
    invalid('A media upload key is required');
  }
  if (mediaType === 'voice') {
    const duration = input.voiceDurationMs;
    if (
      typeof duration !== 'number' ||
      !Number.isInteger(duration) ||
      duration < CHAT_RULES.voiceMinDurationMs ||
      duration > CHAT_RULES.voiceMaxDurationMs
    ) {
      invalid(
        `Voice duration must be between ${CHAT_RULES.voiceMinDurationMs} and ${CHAT_RULES.voiceMaxDurationMs} milliseconds`,
      );
    }
    return { mediaType, mediaKey, voiceDurationMs: duration as number };
  }
  return { mediaType, mediaKey, voiceDurationMs: null };
}

/** Trims and bounds a message body. Returns null when nothing usable remains. */
export function normalizeChatBody(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > CHAT_RULES.maxBodyLength) {
    return null;
  }
  return trimmed;
}

export function truncatePreview(body: string): string {
  // Grapheme-safe: never split combining marks (Tamil/Hindi vowel
  // signs) or emoji sequences when cutting the push preview.
  const max = CHAT_RULES.pushPreviewLength;
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const segments = [...segmenter.segment(body)];
  if (segments.length <= max) {
    return body;
  }
  const kept = segments
    .slice(0, max - 1)
    .map((part) => part.segment)
    .join('');
  return `${kept}…`;
}
