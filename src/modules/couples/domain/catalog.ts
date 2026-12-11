export const INVITE_CODE_PATTERN = /^[A-Z0-9]{3}-[A-Z0-9]{3}$/;

export const MOODS = [
  { emoji: '🥰', label: 'Miss u' },
  { emoji: '💼', label: 'Busy' },
  { emoji: '😴', label: 'Sleepy' },
  { emoji: '🍜', label: 'Eating' },
] as const;

export const REACTION_EMOJI = ['❤️', '🔥', '🥰', '😂', '😢'] as const;

export const SNAP_PRESETS = {
  window: { id: 'window', label: 'Window light', color: '#FFD7B5' },
  coffee: { id: 'coffee', label: 'Coffee cup', color: '#C4A484' },
  dusk: { id: 'dusk', label: 'Street at dusk', color: '#A78BFA' },
} as const;

export type SnapId = keyof typeof SNAP_PRESETS;
export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

export const DOODLE_WIDTHS = [3, 6, 12] as const;
export const DOODLE_MAX_STROKES = 100;
export const DOODLE_MAX_POINTS = 500;
export const COORDINATE_MAX = 4000;
export const NOTE_MAX_LENGTH = 200;
export const ANSWER_MAX_LENGTH = 500;
export const MILESTONE_MAX_LENGTH = 60;
export const MEETUP_TITLE_MAX_LENGTH = 80;
export const KILOMETER_MAX = 20_000;
export const PRESENCE_WINDOW_MS = 2 * 60 * 1000;

export function isMoodPair(emoji: string, label: string): boolean {
  return MOODS.some((mood) => mood.emoji === emoji && mood.label === label);
}

export function snapPreset(id: string): (typeof SNAP_PRESETS)[SnapId] | null {
  if (id === 'window' || id === 'coffee' || id === 'dusk') {
    return SNAP_PRESETS[id];
  }
  return null;
}
