/**
 * The eight tactile messages a partner can send. Mirrors the mobile
 * catalog in `src/features/couple/model/haptics.ts` — labels, emoji, and
 * meanings stay identical so push copy and in-app copy never drift.
 */
export type HapticPattern =
  | 'heartbeat'
  | 'kiss'
  | 'hug'
  | 'miss_you'
  | 'love_you'
  | 'good_night'
  | 'gentle_touch'
  | 'reassurance';

export const HAPTIC_PATTERNS: readonly HapticPattern[] = [
  'heartbeat',
  'kiss',
  'hug',
  'miss_you',
  'love_you',
  'good_night',
  'gentle_touch',
  'reassurance',
];

export interface HapticPatternInfo {
  label: string;
  emoji: string;
  meaning: string;
}

export const HAPTIC_PATTERN_INFO: Record<HapticPattern, HapticPatternInfo> = {
  heartbeat: {
    label: 'Heartbeat',
    emoji: '💓',
    meaning: "I'm thinking about you.",
  },
  kiss: {
    label: 'Kiss',
    emoji: '😘',
    meaning: 'Sending you a kiss.',
  },
  hug: {
    label: 'Hug',
    emoji: '🫂',
    meaning: "Imagine I'm hugging you.",
  },
  miss_you: {
    label: 'Miss You',
    emoji: '🥺',
    meaning: 'I wish you were here.',
  },
  love_you: {
    label: 'Love You',
    emoji: '❤️',
    meaning: 'I love you.',
  },
  good_night: {
    label: 'Good Night',
    emoji: '🌙',
    meaning: 'Sleep well. I am here.',
  },
  gentle_touch: {
    label: 'Gentle Touch',
    emoji: '✨',
    meaning: 'Sending you a little touch.',
  },
  reassurance: {
    label: 'Reassurance',
    emoji: '🕊️',
    meaning: 'You are safe. I am with you.',
  },
};

const PATTERN_SET: ReadonlySet<string> = new Set(HAPTIC_PATTERNS);

export function isHapticPattern(value: unknown): value is HapticPattern {
  return typeof value === 'string' && PATTERN_SET.has(value);
}
