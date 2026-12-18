import { randomUUID } from 'node:crypto';
import type { MediaPurpose } from '@/modules/vinyl/domain/types';
import { extensionFor } from '@/modules/vinyl/domain/rules';

const KEY_PATTERN =
  /^vinyl\/([0-9a-f-]{36})\/(track-audio|cover-photo|reveal-photo|avatar-photo|snap-photo|chat-photo|voice-note|capsule-video)\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/;

/** Object keys are scoped to one home and one purpose, so a key cannot be reused across homes. */
export function newMediaKey(homeId: string, purpose: MediaPurpose, contentType: string): string {
  return `vinyl/${homeId}/${purpose}/${randomUUID()}.${extensionFor(contentType)}`;
}

export function mediaKeyBelongsTo(key: string, homeId: string, purpose: MediaPurpose): boolean {
  const match = KEY_PATTERN.exec(key);
  return Boolean(match && match[1] === homeId && match[2] === purpose);
}
