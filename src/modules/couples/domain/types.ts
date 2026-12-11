export type HomeStatus = 'pending' | 'linked' | 'unlinked';
export type SeatRole = 'creator' | 'invited';
export type MemoryKind = 'doodle' | 'snap' | 'qa' | 'mood';

export interface MoodState {
  emoji: string;
  label: string;
  note: string | null;
}

export interface StrokePoint {
  x: number;
  y: number;
}

export interface DoodleStroke {
  id: string;
  color: string;
  width: 3 | 6 | 12;
  points: StrokePoint[];
}

export interface HomeRecord {
  id: string;
  status: HomeStatus;
  inviteCode: string;
  creatorId: string;
  invitedId: string | null;
  linkedAt: Date | null;
  creatorLastSeenAt: Date | null;
  invitedLastSeenAt: Date | null;
  together: boolean;
  kilometers: number;
  creatorMood: MoodState | null;
  invitedMood: MoodState | null;
  meetupTitle: string | null;
  meetupAt: Date | null;
  questionStreak: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemoryRecord {
  id: string;
  homeId: string;
  authorId: string;
  kind: MemoryKind;
  title: string;
  note: string | null;
  strokes: DoodleStroke[] | null;
  snapId: string | null;
  /** Signed object key of a real snap photo; null for preset snaps and other kinds. */
  mediaKey: string | null;
  /** Signed object key of a voice note attached to a snap; null when none. */
  voiceMediaKey: string | null;
  /** Voice note length in milliseconds; null when no voice attached. */
  voiceDurationMs: number | null;
  /** Voice note waveform peaks (0..1), one per bar; null when no voice attached. */
  voiceWaveform: number[] | null;
  questionId: string | null;
  reactionEmoji: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PromptRecord {
  id: number;
  body: string;
  sortOrder: number;
}

export interface QuestionRecord {
  id: string;
  homeId: string;
  number: number;
  promptId: number;
  prompt: string;
  openedAt: Date;
  completedAt: Date | null;
}

export interface AnswerRecord {
  id: string;
  questionId: string;
  userId: string;
  body: string;
  createdAt: Date;
}

export interface MilestoneRecord {
  id: string;
  homeId: string;
  label: string;
  createdAt: Date;
}

export function seatOf(home: HomeRecord, userId: string): SeatRole | null {
  if (home.creatorId === userId) {
    return 'creator';
  }
  if (home.invitedId === userId) {
    return 'invited';
  }
  return null;
}

export function partnerIdOf(home: HomeRecord, userId: string): string | null {
  const seat = seatOf(home, userId);
  if (seat === 'creator') {
    return home.invitedId;
  }
  if (seat === 'invited') {
    return home.creatorId;
  }
  return null;
}
