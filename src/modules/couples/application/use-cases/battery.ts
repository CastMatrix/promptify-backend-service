import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { BatteryRepository } from '@/modules/couples/domain/repositories/battery-repository';
import {
  assertValidBatteryLevel,
  type BatteryRecord,
} from '@/modules/couples/domain/battery';
import { partnerIdOf, type HomeRecord } from '@/modules/couples/domain/types';
import { NotFoundError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const BATTERY_UPDATE_EVENT = 'partner:battery:update';

/** One member's latest check-in as sent to the other phone. */
export interface BatteryShare {
  level: number;
  isCharging: boolean;
  updatedAt: string;
}

/** Viewer-relative battery view: `yours` always describes the caller. */
export interface BatteryView {
  yours: BatteryShare | null;
  partner: BatteryShare | null;
}

function toShare(record: BatteryRecord): BatteryShare {
  return {
    level: record.level,
    isCharging: record.isCharging,
    updatedAt: record.updatedAt.toISOString(),
  };
}

/** Builds the viewer-relative battery views for a home. */
export class BatteryViews {
  constructor(
    private readonly dependencies: {
      batteries: BatteryRepository;
      couples: CoupleRepository;
    },
  ) {}

  async requireHome(userId: string): Promise<HomeRecord> {
    const home = await this.dependencies.couples.findActiveForUser(userId);
    if (!home) {
      throw new NotFoundError('Home not found');
    }
    return home;
  }

  async viewFor(userId: string): Promise<BatteryView> {
    const home = await this.requireHome(userId);
    const views = await this.viewsForHome(home);
    return views.get(userId) ?? { yours: null, partner: null };
  }

  async viewsForHome(home: HomeRecord): Promise<Map<string, BatteryView>> {
    const { batteries } = this.dependencies;
    const rows = await batteries.findByHomeId(home.id);
    const byUser = new Map(rows.map((row) => [row.userId, row]));
    const members = home.invitedId ? [home.creatorId, home.invitedId] : [home.creatorId];
    const entries = members.map((memberId): readonly [string, BatteryView] => {
      const partnerId = partnerIdOf(home, memberId);
      const mine = byUser.get(memberId);
      const partner = partnerId ? byUser.get(partnerId) : undefined;
      return [
        memberId,
        {
          yours: mine ? toShare(mine) : null,
          partner: partner ? toShare(partner) : null,
        },
      ] as const;
    });
    return new Map(entries);
  }
}

/**
 * Stores the sender's latest battery check-in, then pushes fresh
 * viewer-relative views to both members.
 */
export class UpdateBattery {
  constructor(
    private readonly dependencies: {
      batteries: BatteryRepository;
      views: BatteryViews;
      publisher: RealtimePublisher;
    },
  ) {}

  async execute(input: {
    userId: string;
    level: number;
    isCharging: boolean;
    now?: Date;
  }): Promise<BatteryShare> {
    assertValidBatteryLevel(input.level);
    const { batteries, views, publisher } = this.dependencies;
    const home = await views.requireHome(input.userId);
    const record: BatteryRecord = {
      userId: input.userId,
      homeId: home.id,
      level: input.level,
      isCharging: input.isCharging === true,
      updatedAt: input.now ?? new Date(),
    };
    await batteries.upsert(record);
    const memberViews = await views.viewsForHome(home);
    for (const [memberId, view] of memberViews) {
      publisher.toUser(memberId, BATTERY_UPDATE_EVENT, view);
    }
    return toShare(record);
  }
}

export class GetBatteryView {
  constructor(
    private readonly dependencies: {
      views: BatteryViews;
    },
  ) {}

  async execute(input: { userId: string }): Promise<BatteryView> {
    return this.dependencies.views.viewFor(input.userId);
  }
}
