const DAY_MS = 86_400_000;

export function utcDayNumber(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function togetherDays(linkedAt: Date | null, now: Date): number {
  if (!linkedAt) {
    return 0;
  }
  const days = Math.floor((utcDayNumber(now) - utcDayNumber(linkedAt)) / DAY_MS);
  return days > 0 ? days : 0;
}

export type QuestionRoll =
  | { action: 'keep' }
  | {
      action: 'open';
      streak: number;
    };

/**
 * A completed UTC date counts. A later UTC date with one answer or none resets
 * the streak. More than one missed date also resets it. The next question opens
 * only after the UTC date of the current question has ended.
 */
export function rollQuestion(input: {
  openedAt: Date;
  completedAt: Date | null;
  streak: number;
  now: Date;
}): QuestionRoll {
  const today = utcDayNumber(input.now);
  if (!input.completedAt) {
    if (utcDayNumber(input.openedAt) < today) {
      return { action: 'open', streak: 0 };
    }
    return { action: 'keep' };
  }

  const completedDay = utcDayNumber(input.completedAt);
  if (completedDay >= today) {
    return { action: 'keep' };
  }
  const missedADay = today - completedDay > DAY_MS;
  return { action: 'open', streak: missedADay ? 0 : input.streak };
}
