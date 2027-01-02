import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  TelepathyPromptRepository,
  TelepathySessionRepository,
} from '@/modules/couples/domain/repositories/telepathy-repository';
import {
  choicesMatch,
  pickTelepathyRound,
  type TelepathyPromptRecord,
  type TelepathySessionRecord,
} from '@/modules/couples/domain/telepathy';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  GetTelepathy,
  NextTelepathy,
  ResetTelepathy,
  StartTelepathy,
  SubmitTelepathyEntry,
  TelepathyViews,
  TELEPATHY_UPDATE_EVENT,
} from '@/modules/couples/application/use-cases/telepathy';
import { ConflictError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '99999999-9999-4999-8999-999999999999';
const HOME_ID = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-17T10:00:00.000Z');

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

function prompt(
  id: string,
  category: string,
  surprise = false,
): TelepathyPromptRecord {
  return {
    id,
    text: `Question ${id}`,
    category,
    options: ['One', 'Two', 'Three', 'Four'],
    surprise,
  };
}

const BANK: TelepathyPromptRecord[] = [
  prompt('p-1', 'romance'),
  prompt('p-2', 'fun'),
  prompt('p-3', 'everyday'),
  prompt('p-4', 'future'),
  prompt('p-5', 'memories'),
  prompt('p-6', 'deep'),
  prompt('p-7', 'fun', true),
];

class FakeSessions implements TelepathySessionRepository {
  byHome = new Map<string, TelepathySessionRecord>();

  async findSessionByHomeId(homeId: string): Promise<TelepathySessionRecord | null> {
    return this.byHome.get(homeId) ?? null;
  }

  async upsertSession(record: TelepathySessionRecord): Promise<void> {
    this.byHome.set(record.homeId, record);
  }

  async deleteByHomeId(homeId: string): Promise<void> {
    this.byHome.delete(homeId);
  }
}

class FakePrompts implements TelepathyPromptRepository {
  constructor(private readonly bank: TelepathyPromptRecord[]) {}

  async listPrompts(): Promise<TelepathyPromptRecord[]> {
    return this.bank;
  }
}

function makeRig(options: {
  home: HomeRecord | null;
  bank?: TelepathyPromptRecord[];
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
  const prompts = new FakePrompts(options.bank ?? BANK);
  const views = new TelepathyViews({ sessions, couples, prompts });
  const mutationDeps = {
    sessions,
    prompts,
    views,
    publisher,
    random: options.random ?? (() => 0),
  };
  return {
    sessions,
    sent,
    get: new GetTelepathy({ views }),
    start: new StartTelepathy(mutationDeps),
    submit: new SubmitTelepathyEntry(mutationDeps),
    next: new NextTelepathy(mutationDeps),
    reset: new ResetTelepathy(mutationDeps),
  };
}

const at = (ms: number) => new Date(NOW.getTime() + ms);

describe('telepathy round dealing', () => {
  it('deals five daily questions and can include a surprise', () => {
    const round = pickTelepathyRound(BANK, 'daily', () => 0);
    expect(round).toHaveLength(5);
    expect(round.some(question => question.surprise)).toBe(true);
  });

  it('deals only the chosen category', () => {
    const round = pickTelepathyRound(BANK, 'daily', () => 0, 'romance');
    expect(round.length).toBeGreaterThan(0);
    expect(round.every(question => question.category === 'romance')).toBe(true);
  });

  it('matches only the same choice', () => {
    expect(choicesMatch(1, 1)).toBe(true);
    expect(choicesMatch(1, 2)).toBe(false);
    expect(choicesMatch(null, 1)).toBe(false);
  });
});

describe('StartTelepathy', () => {
  it('deals the same questions to both partners', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    const viewA = await rig.start.execute({ userId: USER_A, mode: 'daily', now: NOW });
    expect(viewA.phase).toBe('answering');
    expect(viewA.totalQuestions).toBe(5);
    expect(viewA.prompt?.options).toHaveLength(4);
    const viewB = await rig.get.execute({ userId: USER_B, now: NOW });
    expect(viewB.prompt?.text).toBe(viewA.prompt?.text);
    expect(viewB.youAnswered).toBe(false);
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: TELEPATHY_UPDATE_EVENT }),
    );
  });

  it('starts a category round with only that category', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    const view = await rig.start.execute({
      userId: USER_A,
      category: 'deep',
      now: NOW,
    });
    expect(view.phase).toBe('answering');
    expect(view.prompt?.category).toBe('deep');
  });

  it('refuses a second start and unlinked play', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await expect(rig.start.execute({ userId: USER_B, now: at(1000) })).rejects.toBeInstanceOf(
      ConflictError,
    );

    const pending = makeRig({ home: pendingHome });
    await expect(pending.start.execute({ userId: USER_A, now: NOW })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('refuses unknown users', async () => {
    const rig = makeRig({ home: linkedHome });
    await expect(rig.get.execute({ userId: USER_C, now: NOW })).rejects.toThrow(/Home not found/);
  });
});

describe('submit and reveal', () => {
  it('keeps choices secret until both are in', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, now: NOW });

    const afterA = await rig.submit.execute({
      userId: USER_A,
      choice: 1,
      now: at(1000),
    });
    expect(afterA.phase).toBe('answering');
    expect(afterA.yourChoice).toBe(1);
    expect(afterA.youAnswered).toBe(true);
    expect(afterA.partnerAnswered).toBe(false);
    expect(afterA.matched).toBeNull();

    const viewB = await rig.get.execute({ userId: USER_B, now: at(2000) });
    expect(viewB.partnerAnswered).toBe(true);
    expect(viewB.partnerChoice).toBeNull();
    expect(viewB.yourChoice).toBeNull();
  });

  it('reveals a match and grows the match streak', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({ userId: USER_A, choice: 2, now: at(1000) });
    const revealed = await rig.submit.execute({
      userId: USER_B,
      choice: 2,
      now: at(2000),
    });
    expect(revealed.phase).toBe('revealed');
    expect(revealed.matched).toBe(true);
    expect(revealed.yourChoice).toBe(2);
    expect(revealed.partnerChoice).toBe(2);
    expect(revealed.matches).toBe(1);
    expect(revealed.currentStreak).toBe(1);
    expect(revealed.sessionMatches).toBe(1);
  });

  it('reveals a mismatch without calling it a failure score', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({ userId: USER_A, choice: 0, now: at(1000) });
    const revealed = await rig.submit.execute({
      userId: USER_B,
      choice: 3,
      now: at(2000),
    });
    expect(revealed.matched).toBe(false);
    expect(revealed.matches).toBe(0);
    expect(revealed.currentStreak).toBe(0);
  });
});

describe('finishing a round', () => {
  async function answerCurrent(
    rig: ReturnType<typeof makeRig>,
    choiceA: number,
    choiceB: number,
    stamp: number,
  ) {
    await rig.submit.execute({ userId: USER_A, choice: choiceA, now: at(stamp) });
    await rig.submit.execute({ userId: USER_B, choice: choiceB, now: at(stamp + 1) });
    await rig.next.execute({ userId: USER_A, now: at(stamp + 2) });
    return rig.next.execute({ userId: USER_B, now: at(stamp + 3) });
  }

  it('finishes after the last reveal and stores a gentle result', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, mode: 'fun', now: NOW });
    let view = await rig.get.execute({ userId: USER_A, now: NOW });
    const total = view.totalQuestions;
    for (let index = 0; index < total; index += 1) {
      view = await answerCurrent(rig, 1, index === 0 ? 1 : 0, 1000 + index * 10);
    }
    expect(view.phase).toBe('finished');
    expect(view.results?.total).toBe(total);
    expect(view.results?.matched).toBe(1);
    expect(view.results?.percent).toBe(Math.round((1 / total) * 100));
    expect(view.lastSession?.matched).toBe(1);
    expect(view.dayStreak).toBe(1);
    expect(view.roundsPlayed).toBe(1);
  });

  it('reset returns to the lobby keeping history', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, mode: 'fun', now: NOW });
    const total = (await rig.get.execute({ userId: USER_A, now: NOW })).totalQuestions;
    for (let index = 0; index < total; index += 1) {
      await answerCurrent(rig, 1, 1, 1000 + index * 10);
    }
    const view = await rig.reset.execute({ userId: USER_B, now: at(9000) });
    expect(view.phase).toBe('idle');
    expect(view.prompt).toBeNull();
    expect(view.history).toHaveLength(1);
    expect(view.dayStreak).toBe(1);
  });
});
