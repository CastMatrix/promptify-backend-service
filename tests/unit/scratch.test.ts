import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  ScratchSessionRepository,
  ScratchSurpriseRepository,
} from '@/modules/couples/domain/repositories/scratch-repository';
import {
  normalizeFoilTheme,
  normalizeScratchPercent,
  pickNextSurprise,
  type ScratchSessionRecord,
  type ScratchSurpriseRecord,
} from '@/modules/couples/domain/scratch';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  DealScratch,
  GetScratch,
  ReportScratchProgress,
  ResetScratch,
  RevealScratch,
  ScratchViews,
  SetScratchFoil,
  SCRATCH_UPDATE_EVENT,
} from '@/modules/couples/application/use-cases/scratch';
import { ConflictError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '99999999-9999-4999-8999-999999999999';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-24T10:00:00.000Z');

const linkedHome = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

const pendingHome = {
  ...linkedHome,
  status: 'pending',
  invitedId: null,
} as unknown as HomeRecord;

const BANK: ScratchSurpriseRecord[] = [
  { id: 's-1', text: 'Meet me at Cubbon Park at 7', category: 'Sweet Notes' },
  { id: 's-2', text: 'Breakfast in bed is coming', category: 'At-Home Treats' },
  { id: 's-3', text: 'Sunset walk with cutting chai', category: 'Little Dates' },
];

class FakeSessions implements ScratchSessionRepository {
  byHome = new Map<string, ScratchSessionRecord>();

  async findSessionByHomeId(homeId: string): Promise<ScratchSessionRecord | null> {
    return this.byHome.get(homeId) ?? null;
  }

  async upsertSession(record: ScratchSessionRecord): Promise<void> {
    this.byHome.set(record.homeId, record);
  }

  async deleteByHomeId(homeId: string): Promise<void> {
    this.byHome.delete(homeId);
  }
}

class FakeSurprises implements ScratchSurpriseRepository {
  constructor(private readonly bank: ScratchSurpriseRecord[]) {}

  async listSurprises(): Promise<ScratchSurpriseRecord[]> {
    return this.bank;
  }
}

function makeRig(options: {
  home: HomeRecord | null;
  bank?: ScratchSurpriseRecord[];
  random?: () => number;
}) {
  const sessions = new FakeSessions();
  const sent: Array<{ userId: string; event: string; payload: unknown }> = [];
  const couples = {
    findActiveForUser: async (userId: string) =>
      options.home && (userId === USER_A || userId === USER_B) ? options.home : null,
  } as unknown as CoupleRepository;
  const publisher = {
    toHome: () => undefined,
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, payload });
    },
  } as unknown as RealtimePublisher;
  const views = new ScratchViews({ sessions, couples });
  const mutationDeps = {
    sessions,
    surprises: new FakeSurprises(options.bank ?? BANK),
    views,
    publisher,
    random: options.random,
  };
  return {
    sessions,
    sent,
    get: new GetScratch({ views }),
    deal: new DealScratch(mutationDeps),
    progress: new ReportScratchProgress(mutationDeps),
    reveal: new RevealScratch(mutationDeps),
    foil: new SetScratchFoil(mutationDeps),
    reset: new ResetScratch(mutationDeps),
  };
}

const at = (ms: number) => new Date(NOW.getTime() + ms);

describe('percent and foil rules', () => {
  it('accepts whole percents in range only', () => {
    expect(normalizeScratchPercent(0)).toBe(0);
    expect(normalizeScratchPercent(55)).toBe(55);
    expect(normalizeScratchPercent(100)).toBe(100);
    expect(() => normalizeScratchPercent(-1)).toThrow(/between/);
    expect(() => normalizeScratchPercent(101)).toThrow(/between/);
    expect(() => normalizeScratchPercent(12.5)).toThrow(/whole number/);
    expect(() => normalizeScratchPercent('55')).toThrow(/whole number/);
  });

  it('accepts only the known foil themes', () => {
    expect(normalizeFoilTheme('gold')).toBe('gold');
    expect(normalizeFoilTheme('silver')).toBe('silver');
    expect(normalizeFoilTheme('rose')).toBe('rose');
    expect(() => normalizeFoilTheme('purple')).toThrow(/Foil must be/);
  });

  it('deals a surprise that is not the previous one', () => {
    const picked = pickNextSurprise(BANK, 's-1', () => 0);
    expect(picked?.id).toBe('s-2');
    expect(pickNextSurprise([], null, () => 0)).toBeNull();
  });
});

describe('deal', () => {
  it('hides the surprise text from both partners until reveal', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    const viewA = await rig.deal.execute({ userId: USER_A, now: NOW });
    expect(viewA.phase).toBe('active');
    expect(viewA.surpriseText).toBeNull();
    expect(viewA.surpriseCategory).toBe('Sweet Notes');
    expect(viewA.dealtByMe).toBe(true);
    expect(viewA.scratchPercent).toBe(0);

    const viewB = await rig.get.execute({ userId: USER_B, now: NOW });
    expect(viewB.phase).toBe('active');
    expect(viewB.surpriseText).toBeNull();
    expect(viewB.dealtByMe).toBe(false);
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: SCRATCH_UPDATE_EVENT }),
    );
  });

  it('refuses a second deal, unlinked play, and unknown users', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.deal.execute({ userId: USER_A, now: NOW });
    await expect(rig.deal.execute({ userId: USER_B, now: at(1000) })).rejects.toBeInstanceOf(
      ConflictError,
    );

    const pending = makeRig({ home: pendingHome });
    await expect(pending.deal.execute({ userId: USER_A, now: NOW })).rejects.toBeInstanceOf(
      ConflictError,
    );

    await expect(rig.get.execute({ userId: USER_C, now: NOW })).rejects.toThrow(/Home not found/);
  });
});

describe('progress and reveal', () => {
  it('keeps progress monotonic and broadcasts only changes', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.deal.execute({ userId: USER_A, now: NOW });
    const sentAfterDeal = rig.sent.length;

    const view = await rig.progress.execute({ userId: USER_A, percent: 60, now: at(1000) });
    expect(view.scratchPercent).toBe(60);
    expect(rig.sent.length).toBeGreaterThan(sentAfterDeal);

    const sentAfterProgress = rig.sent.length;
    const lower = await rig.progress.execute({ userId: USER_B, percent: 20, now: at(2000) });
    expect(lower.scratchPercent).toBe(60);
    expect(rig.sent.length).toBe(sentAfterProgress);
  });

  it('refuses progress without a live card and bad percents', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await expect(
      rig.progress.execute({ userId: USER_A, percent: 10, now: NOW }),
    ).rejects.toBeInstanceOf(ConflictError);

    await rig.deal.execute({ userId: USER_A, now: NOW });
    await expect(
      rig.progress.execute({ userId: USER_A, percent: 140, now: at(1000) }),
    ).rejects.toThrow(/between/);
  });

  it('refuses an early reveal, then reveals the text to both', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.deal.execute({ userId: USER_A, now: NOW });
    await expect(
      rig.reveal.execute({ userId: USER_A, percent: 49, now: at(1000) }),
    ).rejects.toThrow(/at least 50%/);

    const revealed = await rig.reveal.execute({ userId: USER_B, percent: 55, now: at(2000) });
    expect(revealed.phase).toBe('revealed');
    expect(revealed.surpriseText).toBe(BANK[0]!.text);
    expect(revealed.revealedByMe).toBe(true);
    expect(revealed.roundsPlayed).toBe(1);

    const viewA = await rig.get.execute({ userId: USER_A, now: at(3000) });
    expect(viewA.surpriseText).toBe(BANK[0]!.text);
    expect(viewA.revealedByMe).toBe(false);
  });

  it('counts the stored max percent toward the reveal', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.deal.execute({ userId: USER_A, now: NOW });
    await rig.progress.execute({ userId: USER_A, percent: 58, now: at(1000) });
    const revealed = await rig.reveal.execute({ userId: USER_B, percent: 10, now: at(2000) });
    expect(revealed.phase).toBe('revealed');
    expect(revealed.scratchPercent).toBe(58);
  });
});

describe('foil, next deal, and reset', () => {
  it('shares the foil choice and refuses garbage', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.deal.execute({ userId: USER_A, now: NOW });
    const view = await rig.foil.execute({ userId: USER_B, foilTheme: 'rose', now: at(1000) });
    expect(view.foilTheme).toBe('rose');
    const viewA = await rig.get.execute({ userId: USER_A, now: at(2000) });
    expect(viewA.foilTheme).toBe('rose');
    await expect(
      rig.foil.execute({ userId: USER_A, foilTheme: 'purple', now: at(3000) }),
    ).rejects.toThrow(/Foil must be/);
  });

  it('deals a different surprise after a reveal, keeping stats', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.deal.execute({ userId: USER_A, now: NOW });
    await rig.reveal.execute({ userId: USER_A, percent: 80, now: at(1000) });

    const next = await rig.deal.execute({ userId: USER_B, now: at(2000) });
    expect(next.phase).toBe('active');
    expect(next.surpriseText).toBeNull();
    expect(next.surpriseCategory).toBe('At-Home Treats');
    expect(next.roundsPlayed).toBe(1);
    expect(next.scratchPercent).toBe(0);
  });

  it('reset returns to idle keeping stats and foil', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.deal.execute({ userId: USER_A, now: NOW });
    await rig.foil.execute({ userId: USER_A, foilTheme: 'silver', now: at(500) });
    await rig.reveal.execute({ userId: USER_A, percent: 90, now: at(1000) });
    const view = await rig.reset.execute({ userId: USER_B, now: at(2000) });
    expect(view.phase).toBe('idle');
    expect(view.surpriseText).toBeNull();
    expect(view.roundsPlayed).toBe(1);
    expect(view.foilTheme).toBe('silver');
  });
});
