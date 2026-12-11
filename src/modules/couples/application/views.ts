import { NotFoundError } from '@/shared/errors/app-error';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import { PRESENCE_WINDOW_MS, snapPreset } from '@/modules/couples/domain/catalog';
import { togetherDays } from '@/modules/couples/domain/time';
import type {
  HomeRecord,
  MemoryRecord,
  MilestoneRecord,
  MoodState,
  SeatRole,
} from '@/modules/couples/domain/types';
import { partnerIdOf, seatOf } from '@/modules/couples/domain/types';

export interface MemberView {
  id: string;
  name: string;
  /** Signed profile photo URL when the member has one and the caller resolved it. */
  avatarUrl: string | null;
  role: SeatRole;
}

export type AvatarUrlResolver = (avatarKey: string) => Promise<string | null>;

/** Resolves a stored media key to a short-lived signed download URL. */
export type MediaUrlResolver = (mediaKey: string) => Promise<string | null>;

export interface HomeView {
  id: string;
  status: HomeRecord['status'];
  inviteCode: string | null;
  linkedAt: string | null;
  togetherDays: number;
  you: MemberView;
  partner: MemberView | null;
  presence: { partnerOnline: boolean };
  distance: { together: boolean; kilometers: number };
  moods: { yours: MoodState | null; partner: MoodState | null };
  meetup: { title: string; meetupAt: string } | null;
}

export interface MemoryView {
  id: string;
  kind: MemoryRecord['kind'];
  title: string;
  createdAt: string;
  authorId: string;
  note: string | null;
  strokes: MemoryRecord['strokes'];
  snap: {
    id: string;
    label: string;
    color: string;
    photoUrl: string | null;
    voice: { url: string | null; durationMs: number; waveform: number[] } | null;
  } | null;
  reaction: { emoji: string } | null;
}

export interface QuestionView {
  number: number;
  prompt: string;
  streak: number;
  yourAnswer: string | null;
  partnerAnswer: string | null;
  partnerHasAnswered: boolean;
  locked: boolean;
}

export interface MilestoneView {
  id: string;
  label: string;
  createdAt: string;
}

export async function presentHome(
  home: HomeRecord,
  userId: string,
  users: UserRepository,
  now: Date,
  resolveAvatarUrl?: AvatarUrlResolver,
): Promise<HomeView> {
  const role = seatOf(home, userId);
  if (!role) {
    throw new NotFoundError('Home not found');
  }
  const you = await memberView(users, userId, role, resolveAvatarUrl);
  const otherId = partnerIdOf(home, userId);
  const partner =
    home.status === 'linked' && otherId
      ? await memberView(users, otherId, opposite(role), resolveAvatarUrl)
      : null;
  const partnerSeen = role === 'creator' ? home.invitedLastSeenAt : home.creatorLastSeenAt;
  const yours = role === 'creator' ? home.creatorMood : home.invitedMood;
  const partnerMood = role === 'creator' ? home.invitedMood : home.creatorMood;

  return {
    id: home.id,
    status: home.status,
    inviteCode: home.status === 'pending' && role === 'creator' ? home.inviteCode : null,
    linkedAt: home.linkedAt ? home.linkedAt.toISOString() : null,
    togetherDays: home.status === 'linked' ? togetherDays(home.linkedAt, now) : 0,
    you,
    partner,
    presence: { partnerOnline: isOnline(partnerSeen, now) },
    distance: { together: home.together, kilometers: home.kilometers },
    moods: { yours, partner: partner ? partnerMood : null },
    meetup:
      home.meetupTitle && home.meetupAt
        ? { title: home.meetupTitle, meetupAt: home.meetupAt.toISOString() }
        : null,
  };
}

export async function presentMemory(
  memory: MemoryRecord,
  viewerId: string,
  revealedQuestionIds: ReadonlySet<string>,
  resolveMediaUrl?: MediaUrlResolver,
): Promise<MemoryView> {
  const concealed =
    memory.kind === 'qa' &&
    memory.authorId !== viewerId &&
    memory.questionId !== null &&
    !revealedQuestionIds.has(memory.questionId);
  const preset = memory.snapId ? snapPreset(memory.snapId) : null;
  let voice: { url: string | null; durationMs: number; waveform: number[] } | null =
    null;
  if (memory.voiceMediaKey) {
    let voiceUrl: string | null = null;
    if (resolveMediaUrl) {
      try {
        voiceUrl = await resolveMediaUrl(memory.voiceMediaKey);
      } catch {
        voiceUrl = null;
      }
    }
    voice = {
      url: voiceUrl,
      durationMs: memory.voiceDurationMs ?? 0,
      waveform: memory.voiceWaveform ?? [],
    };
  }
  let snap: MemoryView['snap'] = preset ? { ...preset, photoUrl: null, voice } : null;
  if (!preset && memory.mediaKey) {
    let photoUrl: string | null = null;
    if (resolveMediaUrl) {
      try {
        photoUrl = await resolveMediaUrl(memory.mediaKey);
      } catch {
        photoUrl = null;
      }
    }
    snap = { id: 'photo', label: memory.title, color: '#000000', photoUrl, voice };
  }
  return {
    id: memory.id,
    kind: memory.kind,
    title: memory.title,
    createdAt: memory.createdAt.toISOString(),
    authorId: memory.authorId,
    note: concealed ? null : memory.note,
    strokes: memory.kind === 'doodle' ? (memory.strokes ?? []) : null,
    snap,
    reaction: memory.reactionEmoji ? { emoji: memory.reactionEmoji } : null,
  };
}

export function presentMilestone(milestone: MilestoneRecord): MilestoneView {
  return {
    id: milestone.id,
    label: milestone.label,
    createdAt: milestone.createdAt.toISOString(),
  };
}

async function memberView(
  users: UserRepository,
  userId: string,
  role: SeatRole,
  resolveAvatarUrl?: AvatarUrlResolver,
): Promise<MemberView> {
  const user = await users.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }
  let avatarUrl: string | null = null;
  if (user.avatarKey && resolveAvatarUrl) {
    try {
      avatarUrl = await resolveAvatarUrl(user.avatarKey);
    } catch {
      avatarUrl = null;
    }
  }
  return { id: user.id, name: user.displayName, avatarUrl, role };
}

function opposite(role: SeatRole): SeatRole {
  return role === 'creator' ? 'invited' : 'creator';
}

function isOnline(seenAt: Date | null, now: Date): boolean {
  if (!seenAt) {
    return false;
  }
  const elapsed = now.getTime() - seenAt.getTime();
  return elapsed >= 0 && elapsed <= PRESENCE_WINDOW_MS;
}
