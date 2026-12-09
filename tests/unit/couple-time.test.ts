import { rollQuestion, togetherDays } from '@/modules/couples/domain/time';

describe('couple dates', () => {
  it('counts whole UTC days from the link date', () => {
    const linkedAt = new Date('2026-12-08T22:30:00.000Z');
    expect(togetherDays(linkedAt, new Date('2026-12-08T23:00:00.000Z'))).toBe(0);
    expect(togetherDays(linkedAt, new Date('2026-12-10T01:00:00.000Z'))).toBe(2);
    expect(togetherDays(null, new Date('2026-12-10T01:00:00.000Z'))).toBe(0);
  });

  it('keeps a completed day, then resets when a UTC date ends unanswered', () => {
    const openedAt = new Date('2026-12-08T08:00:00.000Z');
    const completedAt = new Date('2026-12-08T21:00:00.000Z');
    expect(
      rollQuestion({
        openedAt,
        completedAt,
        streak: 4,
        now: new Date('2026-12-08T22:00:00.000Z'),
      }),
    ).toEqual({ action: 'keep' });
    expect(
      rollQuestion({
        openedAt,
        completedAt,
        streak: 4,
        now: new Date('2026-12-09T00:05:00.000Z'),
      }),
    ).toEqual({ action: 'open', streak: 4 });
    expect(
      rollQuestion({
        openedAt,
        completedAt: null,
        streak: 4,
        now: new Date('2026-12-09T00:05:00.000Z'),
      }),
    ).toEqual({ action: 'open', streak: 0 });
    expect(
      rollQuestion({
        openedAt,
        completedAt,
        streak: 4,
        now: new Date('2026-12-11T00:05:00.000Z'),
      }),
    ).toEqual({ action: 'open', streak: 0 });
  });
});
