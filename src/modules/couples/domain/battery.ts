import { DomainException } from '@/shared/domain/domain-exception';

/** One member's latest battery check-in. Only the newest reading is kept. */
export interface BatteryRecord {
  userId: string;
  homeId: string;
  /** Whole percent, 0–100. */
  level: number;
  isCharging: boolean;
  updatedAt: Date;
}

export function assertValidBatteryLevel(level: unknown): asserts level is number {
  const valid =
    typeof level === 'number' &&
    Number.isInteger(level) &&
    level >= 0 &&
    level <= 100;
  if (!valid) {
    throw new DomainException(
      'INVALID_BATTERY_LEVEL',
      'Battery level must be a whole percentage between 0 and 100',
    );
  }
}
