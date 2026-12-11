import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import { MAX_IMAGE_BYTES } from '@/modules/vinyl/domain/rules';
import { CreateSnapUpload } from '@/modules/couples/application/use-cases/memories';

const USER_A = '11111111-1111-4111-8111-111111111111';
const HOME_ID = '33333333-3333-4333-8333-333333333333';

function makeUpload(options: { home: unknown; storage: ObjectStorage | null }) {
  const calls: unknown[] = [];
  const upload = new CreateSnapUpload({
    couples: {
      findActiveForUser: async () => options.home,
    } as unknown as CoupleRepository,
    storage:
      options.storage ??
      ({
        driver: 'local',
        createUploadUrl: async (input: unknown) => {
          calls.push(input);
          return {
            url: 'https://storage.test/upload',
            method: 'PUT',
            headers: { 'content-type': 'image/jpeg' },
            expiresAt: new Date('2026-12-10T21:00:00.000Z'),
          };
        },
        createDownloadUrl: async () => 'https://storage.test/file',
        stat: async () => null,
        delete: async () => undefined,
      } satisfies ObjectStorage),
  });
  return { upload, calls };
}

describe('CreateSnapUpload', () => {
  it('issues a ticket scoped to the caller home and snap-photo purpose', async () => {
    const { upload, calls } = makeUpload({ home: { id: HOME_ID }, storage: null });
    const ticket = await upload.execute({
      userId: USER_A,
      contentType: 'image/jpeg',
      sizeBytes: 2048,
    });
    expect(ticket.key).toMatch(
      new RegExp(`^vinyl/${HOME_ID}/snap-photo/[0-9a-f-]{36}\\.jpg$`),
    );
    expect(ticket.uploadUrl).toBe('https://storage.test/upload');
    expect(ticket.method).toBe('PUT');
    expect(calls).toEqual([
      expect.objectContaining({ key: ticket.key, contentType: 'image/jpeg', sizeBytes: 2048 }),
    ]);
  });

  it('rejects unsupported file types', async () => {
    const { upload } = makeUpload({ home: { id: HOME_ID }, storage: null });
    await expect(
      upload.execute({ userId: USER_A, contentType: 'image/gif', sizeBytes: 10 }),
    ).rejects.toThrow('not supported');
  });

  it('rejects files over the image size limit', async () => {
    const { upload } = makeUpload({ home: { id: HOME_ID }, storage: null });
    await expect(
      upload.execute({
        userId: USER_A,
        contentType: 'image/png',
        sizeBytes: MAX_IMAGE_BYTES + 1,
      }),
    ).rejects.toThrow('too large');
  });

  it('rejects callers without an active home', async () => {
    const { upload } = makeUpload({ home: null, storage: null });
    await expect(
      upload.execute({ userId: USER_A, contentType: 'image/jpeg', sizeBytes: 10 }),
    ).rejects.toThrow('Home not found');
  });

  it('rejects when photo storage is unavailable', async () => {
    const upload = new CreateSnapUpload({
      couples: {
        findActiveForUser: async () => ({ id: HOME_ID }),
      } as unknown as CoupleRepository,
      storage: null,
    });
    await expect(
      upload.execute({ userId: USER_A, contentType: 'image/jpeg', sizeBytes: 10 }),
    ).rejects.toThrow('unavailable');
  });

  it('issues a voice-note ticket scoped to the caller home for audio files', async () => {
    const { upload, calls } = makeUpload({ home: { id: HOME_ID }, storage: null });
    const ticket = await upload.execute({
      userId: USER_A,
      contentType: 'audio/mp4',
      sizeBytes: 4096,
      purpose: 'voice-note',
    });
    expect(ticket.key).toMatch(
      new RegExp(`^vinyl/${HOME_ID}/voice-note/[0-9a-f-]{36}\\.m4a$`),
    );
    expect(calls).toEqual([
      expect.objectContaining({ key: ticket.key, contentType: 'audio/mp4', sizeBytes: 4096 }),
    ]);
  });

  it('rejects images on the voice-note purpose', async () => {
    const { upload } = makeUpload({ home: { id: HOME_ID }, storage: null });
    await expect(
      upload.execute({
        userId: USER_A,
        contentType: 'image/jpeg',
        sizeBytes: 10,
        purpose: 'voice-note',
      }),
    ).rejects.toThrow('not supported');
  });
});
