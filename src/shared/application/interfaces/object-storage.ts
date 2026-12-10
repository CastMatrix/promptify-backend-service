export interface PresignedUpload {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface StoredObject {
  key: string;
  sizeBytes: number;
  contentType: string | null;
}

/**
 * Binary storage for user media. Clients upload and download directly with short-lived
 * signed URLs, so audio and photos never pass through the API process in production.
 */
export interface ObjectStorage {
  readonly driver: 's3' | 'local';
  /** The signature pins the content type and exact byte size the client declared. */
  createUploadUrl(input: {
    key: string;
    contentType: string;
    sizeBytes: number;
    expiresInSeconds: number;
  }): Promise<PresignedUpload>;
  createDownloadUrl(key: string, expiresInSeconds: number): Promise<string>;
  stat(key: string): Promise<StoredObject | null>;
  delete(keys: readonly string[]): Promise<void>;
}
