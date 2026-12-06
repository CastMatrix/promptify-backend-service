const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

const DURATION_PATTERN = /^(\d+)(ms|s|m|h|d)$/;

export function durationToMs(value: string): number {
  const match = DURATION_PATTERN.exec(value);
  const amount = match?.[1];
  const unit = match?.[2];
  if (!amount || !unit) {
    throw new Error(`Invalid duration "${value}". Expected a value like 15m, 7d, or 30s.`);
  }
  const multiplier = UNIT_MS[unit];
  if (multiplier === undefined) {
    throw new Error(`Invalid duration unit in "${value}".`);
  }
  return Number(amount) * multiplier;
}

export function addDuration(from: Date, duration: string): Date {
  return new Date(from.getTime() + durationToMs(duration));
}

export function isDuration(value: string): boolean {
  return DURATION_PATTERN.test(value);
}
