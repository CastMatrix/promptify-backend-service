import { randomUUID } from 'node:crypto';
import type { Logger } from 'pino';
import type {
  PushDeviceRepository,
  PushPlatform,
} from '@/modules/notifications/domain/push-device';
import type { PushMessage, PushSender } from '@/modules/notifications/application/push-sender';

export class RegisterPushToken {
  constructor(private readonly devices: PushDeviceRepository) {}

  async execute(input: {
    userId: string;
    token: string;
    platform: PushPlatform;
    now?: Date;
  }): Promise<void> {
    const now = input.now ?? new Date();
    await this.devices.upsert({
      id: randomUUID(),
      userId: input.userId,
      token: input.token,
      platform: input.platform,
      createdAt: now,
      updatedAt: now,
    });
  }
}

export class UnregisterPushToken {
  constructor(private readonly devices: PushDeviceRepository) {}

  async execute(input: { userId: string; token: string }): Promise<void> {
    await this.devices.remove(input.userId, input.token);
  }
}

/**
 * Delivers a push to every device of a user. Delivery problems are logged and never
 * fail the request that triggered them.
 */
export class PushNotificationService {
  constructor(
    private readonly dependencies: {
      devices: PushDeviceRepository;
      sender: PushSender;
      logger: Logger;
    },
  ) {}

  async notify(userId: string, message: PushMessage): Promise<void> {
    try {
      const tokens = await this.dependencies.devices.tokensFor(userId);
      if (tokens.length === 0) {
        return;
      }
      const result = await this.dependencies.sender.send(tokens, message);
      if (result.invalidTokens.length > 0) {
        await this.dependencies.devices.removeTokens(result.invalidTokens);
      }
    } catch (error) {
      this.dependencies.logger.warn({ err: error, userId }, 'push notification failed');
    }
  }
}
