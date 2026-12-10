import { mediaKeyBelongsTo, newMediaKey } from '@/modules/vinyl/domain/media-key';
import {
  canEdit,
  canPlayTogether,
  canView,
  hasReveal,
  revealUnlocked,
} from '@/modules/vinyl/domain/policy';
import { normalizeContentType } from '@/modules/vinyl/domain/rules';
import type { VinylRecord } from '@/modules/vinyl/domain/types';

const HOME = '11111111-1111-4111-8111-111111111111';
const OTHER_HOME = '99999999-9999-4999-8999-999999999999';
const CREATOR = '33333333-3333-4333-8333-333333333333';
const PARTNER = '44444444-4444-4444-8444-444444444444';

function record(overrides: Partial<VinylRecord> = {}): VinylRecord {
  const now = new Date('2026-12-10T10:00:00Z');
  return {
    id: '22222222-2222-4222-8222-222222222222',
    homeId: HOME,
    creatorId: CREATOR,
    recipientId: null,
    title: 'When I Miss You',
    labelText: null,
    labelColor: '#E9B7C9',
    coverPhotoKey: null,
    revealMessage: null,
    revealPhotoKey: null,
    status: 'draft',
    sentAt: null,
    firstPlayedAt: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('vinyl record policy', () => {
  it('keeps drafts private to the creator', () => {
    const draft = record();
    expect(canView(draft, CREATOR)).toBe(true);
    expect(canView(draft, PARTNER)).toBe(false);
    expect(canEdit(draft, CREATOR)).toBe(true);
    expect(canPlayTogether(draft, CREATOR)).toBe(false);
  });

  it('shares a sent record with the recipient while the creator keeps editing', () => {
    const sent = record({ status: 'sent', recipientId: PARTNER, sentAt: new Date() });
    expect(canView(sent, PARTNER)).toBe(true);
    expect(canEdit(sent, CREATOR)).toBe(true);
    expect(canEdit(sent, PARTNER)).toBe(false);
    expect(canPlayTogether(sent, PARTNER)).toBe(true);
    expect(canPlayTogether(sent, CREATOR)).toBe(true);
  });

  it('opens the hidden message for the recipient only after they finish', () => {
    const sent = record({
      status: 'sent',
      recipientId: PARTNER,
      sentAt: new Date(),
      revealMessage: 'Look under your pillow',
    });
    expect(hasReveal(sent)).toBe(true);
    expect(revealUnlocked(sent, CREATOR)).toBe(true);
    expect(revealUnlocked(sent, PARTNER)).toBe(false);
    expect(revealUnlocked({ ...sent, completedAt: new Date() }, PARTNER)).toBe(true);
  });
});

describe('vinyl media keys', () => {
  it('scopes keys to one home and purpose', () => {
    const key = newMediaKey(HOME, 'track-audio', 'audio/mp4; codecs=mp4a');
    expect(key).toMatch(new RegExp(`^vinyl/${HOME}/track-audio/[0-9a-f-]{36}\\.m4a$`));
    expect(mediaKeyBelongsTo(key, HOME, 'track-audio')).toBe(true);
    expect(mediaKeyBelongsTo(key, OTHER_HOME, 'track-audio')).toBe(false);
    expect(mediaKeyBelongsTo(key, HOME, 'cover-photo')).toBe(false);
    expect(mediaKeyBelongsTo(`../${key}`, HOME, 'track-audio')).toBe(false);
  });

  it('normalizes content types', () => {
    expect(normalizeContentType(' Audio/MP4; codecs=mp4a ')).toBe('audio/mp4');
  });
});
