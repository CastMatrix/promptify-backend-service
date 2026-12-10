import type { VinylRecord } from '@/modules/vinyl/domain/types';

export type RecordDirection = 'sent' | 'received';

/** The creator always sees their record. The recipient sees it once it has been sent. */
export function canView(record: VinylRecord, userId: string): boolean {
  if (record.creatorId === userId) {
    return true;
  }
  return record.status === 'sent' && record.recipientId === userId;
}

/**
 * The creator can keep shaping their record after sending it — adding
 * voice messages, trimming tracks, updating the label and surprise —
 * and the partner hears the current pressing. The recipient never edits.
 */
export function canEdit(record: VinylRecord, userId: string): boolean {
  return record.creatorId === userId;
}

export function directionFor(record: VinylRecord, userId: string): RecordDirection {
  return record.creatorId === userId ? 'sent' : 'received';
}

export function hasReveal(record: VinylRecord): boolean {
  return record.revealMessage !== null || record.revealPhotoKey !== null;
}

/** The hidden message opens for the recipient only after they finish the record. */
export function revealUnlocked(record: VinylRecord, userId: string): boolean {
  if (record.creatorId === userId) {
    return true;
  }
  return record.completedAt !== null;
}

/** Only sent records can be played together, so the partner never syncs to a draft. */
export function canPlayTogether(record: VinylRecord, userId: string): boolean {
  return record.status === 'sent' && canView(record, userId);
}
