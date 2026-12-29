import type { MediaPurpose } from '@/modules/vinyl/domain/types';

export const MAX_TRACKS_PER_SIDE = 4;
/** A couple can keep at most this many records in total (drafts and sent). */
export const MAX_RECORDS_PER_HOME = 8;
export const MAX_TRACK_DURATION_MS = 10 * 60 * 1000;
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 100 * 1024 * 1024; 
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const TITLE_MAX = 60;
export const LABEL_TEXT_MAX = 40;
export const REVEAL_MESSAGE_MAX = 500;
export const TRACK_TITLE_MAX = 60;
export const LABEL_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export const AUDIO_CONTENT_TYPES = [
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/mpeg',
] as const;

export const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] as const;

export const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const;

const EXTENSIONS: Record<string, string> = {
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

export interface MediaRule {
  contentTypes: readonly string[];
  maxBytes: number;
}

export function mediaRule(purpose: MediaPurpose): MediaRule {
  if (purpose === 'track-audio' || purpose === 'voice-note') {
    return { contentTypes: AUDIO_CONTENT_TYPES, maxBytes: MAX_AUDIO_BYTES };
  }
  if (purpose === 'capsule-video') {
    return { contentTypes: VIDEO_CONTENT_TYPES, maxBytes: MAX_VIDEO_BYTES };
  }
  return { contentTypes: IMAGE_CONTENT_TYPES, maxBytes: MAX_IMAGE_BYTES };
}

export function normalizeContentType(value: string): string {
  return value.split(';')[0]?.trim().toLowerCase() ?? '';
}

export function extensionFor(contentType: string): string {
  return EXTENSIONS[normalizeContentType(contentType)] ?? 'bin';
}

export const VINYL_LIMITS = {
  maxTracksPerSide: MAX_TRACKS_PER_SIDE,
  maxRecordsPerHome: MAX_RECORDS_PER_HOME,
  maxTrackDurationMs: MAX_TRACK_DURATION_MS,
  maxAudioBytes: MAX_AUDIO_BYTES,
  maxImageBytes: MAX_IMAGE_BYTES,
  audioContentTypes: AUDIO_CONTENT_TYPES,
  imageContentTypes: IMAGE_CONTENT_TYPES,
} as const;
