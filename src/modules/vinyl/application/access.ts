import { NotFoundError, ValidationError } from '@/shared/errors/app-error';
import type { PersistenceContext } from '@/shared/domain/persistence-context';
import type { ObjectStorage, StoredObject } from '@/shared/application/interfaces/object-storage';
import { canView } from '@/modules/vinyl/domain/policy';
import { mediaKeyBelongsTo } from '@/modules/vinyl/domain/media-key';
import { mediaRule, normalizeContentType } from '@/modules/vinyl/domain/rules';
import type { MediaPurpose, VinylRecord } from '@/modules/vinyl/domain/types';
import type { VinylRepository } from '@/modules/vinyl/domain/repositories/vinyl-repository';
import type { HomeDirectory, HomeMembership } from '@/modules/vinyl/application/ports';

export async function requireMembership(
  directory: HomeDirectory,
  userId: string,
): Promise<HomeMembership> {
  const membership = await directory.membershipFor(userId);
  if (!membership) {
    throw new NotFoundError('Home not found');
  }
  return membership;
}

/** Hidden records answer 404 so a partner cannot probe for drafts. */
export async function requireVisibleRecord(input: {
  records: VinylRepository;
  homeId: string;
  recordId: string;
  userId: string;
  ctx?: PersistenceContext;
  lock?: boolean;
}): Promise<VinylRecord> {
  const record = await input.records.findRecord(
    input.homeId,
    input.recordId,
    input.ctx,
    input.lock,
  );
  if (!record || !canView(record, input.userId)) {
    throw new NotFoundError('Record not found');
  }
  return record;
}

/**
 * Confirms an uploaded object before a record points at it: the key is scoped to this home
 * and purpose, the object exists, and its size and type fit the rules.
 */
export async function verifyMedia(input: {
  storage: ObjectStorage;
  key: string;
  homeId: string;
  purpose: MediaPurpose;
}): Promise<StoredObject> {
  if (!mediaKeyBelongsTo(input.key, input.homeId, input.purpose)) {
    throw new ValidationError('That upload does not belong to this home', [
      { path: 'body.key', message: `Expected a ${input.purpose} upload for this home` },
    ]);
  }
  const stored = await input.storage.stat(input.key);
  if (!stored) {
    throw new ValidationError('Upload the file before attaching it');
  }
  const rule = mediaRule(input.purpose);
  const type = stored.contentType ? normalizeContentType(stored.contentType) : null;
  if (stored.sizeBytes <= 0 || stored.sizeBytes > rule.maxBytes) {
    await input.storage.delete([input.key]);
    throw new ValidationError(`Files must be between 1 byte and ${rule.maxBytes} bytes`);
  }
  if (type && !rule.contentTypes.includes(type)) {
    await input.storage.delete([input.key]);
    throw new ValidationError('That file type is not supported');
  }
  return stored;
}

export async function deleteQuietly(
  storage: ObjectStorage,
  keys: Array<string | null>,
): Promise<void> {
  const present = keys.filter((key): key is string => Boolean(key));
  if (present.length === 0) {
    return;
  }
  try {
    await storage.delete(present);
  } catch {
    // Orphaned objects are removed by the bucket lifecycle rule.
  }
}
