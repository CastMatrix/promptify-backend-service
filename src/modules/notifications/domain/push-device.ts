import type { PersistenceContext } from '@/shared/domain/persistence-context';

export type PushPlatform = 'android' | 'ios';

export interface PushDevice {
  id: string;
  userId: string;
  token: string;
  platform: PushPlatform;
  createdAt: Date;
  updatedAt: Date;
}

export interface PushDeviceRepository {
  /** Stores the token for this user, moving it away from any previous owner. */
  upsert(device: PushDevice, ctx?: PersistenceContext): Promise<void>;
  remove(userId: string, token: string, ctx?: PersistenceContext): Promise<void>;
  removeTokens(tokens: readonly string[], ctx?: PersistenceContext): Promise<void>;
  tokensFor(userId: string, ctx?: PersistenceContext): Promise<string[]>;
}
