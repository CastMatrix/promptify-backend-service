import { ValidationError } from '@/shared/errors/app-error';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import { newMediaKey } from '@/modules/vinyl/domain/media-key';
import { mediaRule, normalizeContentType } from '@/modules/vinyl/domain/rules';
import type { MediaPurpose } from '@/modules/vinyl/domain/types';
import type { HomeDirectory } from '@/modules/vinyl/application/ports';
import { requireMembership } from '@/modules/vinyl/application/access';

const UPLOAD_URL_TTL_SECONDS = 15 * 60;

export interface UploadTicket {
  key: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
}

/** Issues a signed PUT URL. The phone uploads the file straight to storage, then attaches the key. */
export class CreateUpload {
  constructor(
    private readonly dependencies: { directory: HomeDirectory; storage: ObjectStorage },
  ) {}

  async execute(input: {
    userId: string;
    purpose: MediaPurpose;
    contentType: string;
    sizeBytes: number;
  }): Promise<UploadTicket> {
    const membership = await requireMembership(this.dependencies.directory, input.userId);
    const rule = mediaRule(input.purpose);
    const contentType = normalizeContentType(input.contentType);
    if (!rule.contentTypes.includes(contentType)) {
      throw new ValidationError('That file type is not supported', [
        { path: 'body.contentType', message: `Use one of ${rule.contentTypes.join(', ')}` },
      ]);
    }
    if (input.sizeBytes > rule.maxBytes) {
      throw new ValidationError('That file is too large', [
        { path: 'body.sizeBytes', message: `Files can be up to ${rule.maxBytes} bytes` },
      ]);
    }
    const key = newMediaKey(membership.homeId, input.purpose, contentType);
    const upload = await this.dependencies.storage.createUploadUrl({
      key,
      contentType,
      sizeBytes: input.sizeBytes,
      expiresInSeconds: UPLOAD_URL_TTL_SECONDS,
    });
    return {
      key,
      uploadUrl: upload.url,
      method: upload.method,
      headers: upload.headers,
      expiresAt: upload.expiresAt.toISOString(),
    };
  }
}
