import {
  AnswerTrivia,
  GetTrivia,
  NextTrivia,
  ResetTrivia,
  StartTriviaRound,
  TRIVIA_UPDATE_EVENT,
  TriviaViews,
  type TriviaView,
} from '@/modules/couples/application/use-cases/trivia';
import {
  assertValidTriviaAnswer,
  pickRoundQuestions,
  type TriviaQuestionRecord,
  type TriviaSessionRecord,
} from '@/modules/couples/domain/trivia';
import type {
  TriviaQuestionRepository,
  TriviaSessionRepository,
} from '@/modules/couples/domain/repositories/trivia-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

const NOW = new Date('2026-12-17T10:00:00Z');
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-8333-8333-8333-8333-8333-8333';

const linkedHome = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

const soloHome = {
  id: HOME_ID,
  status: 'active',
  creatorId: USER_A,
  invitedId: null,
} as unknown as HomeRecord;

/** Six-question bank; with the identity shuffle used below, rounds deal Q1..Q5 in order. */
const BANK: TriviaQuestionRecord[] = [1, 2, 3, 4, 5, 6].map(n => ({
  id: `q-${n}`,
  prompt: `Question ${n}?`,
  guessPrompt: `Question ${n}?`,
  options: [`q${n}-w1`, `q${n}-right`, `q${n}-w2`, `q${n}-w3`],
  correctIndex: 1,
  category: 'ourStory',
  kind: 'shared',
  revealNote: 'Same page.',
}));

function fakeSessions(): TriviaSessionRepository {
  let session: TriviaSessionRecord | null = null;
  return {
    findSessionByHomeId: async homeId => (session?.homeId === homeId ? session : null),
    upsertSession: async record => {
      session = record;
    },
    deleteByHomeId: async homeId => {
      if (session?.homeId === homeId) {
        session = null;
      }
    },
  };
}

function fakeQuestions(bank: TriviaQuestionRecord[]): TriviaQuestionRepository {
  return {
    listQuestions: async () => bank,
    listCustomQuestions: async () => [],
    addCustomQuestion: async input => ({
      id: 'custom-1',
      prompt: input.prompt,
      guessPrompt: input.guessPrompt,
      options: input.options,
      correctIndex: 0,
      category: input.category,
      kind: 'predict',
      revealNote: input.revealNote,
    }),
  };
}

function fakeCouples(home: HomeRecord): CoupleRepository {
  return {
    findActiveForUser: async (userId: string) =>
      userId === USER_A || userId === USER_B ? home : null,
  } as unknown as CoupleRepository;
}

interface SentView {
  userId: string;
  event: string;
  view: TriviaView;
}

function fakePublisher(sent: SentView[]): RealtimePublisher {
  return {
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, view: payload as TriviaView });
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
}

function setup(options?: { bank?: TriviaQuestionRecord[]; home?: HomeRecord }) {
  const sessions = fakeSessions();
  const views = new TriviaViews({
    sessions,
    couples: fakeCouples(options?.home ?? linkedHome),
    questions: fakeQuestions(options?.bank ?? BANK),
  });
  const sent: SentView[] = [];
  const deps = {
    sessions,
    questions: fakeQuestions(options?.bank ?? BANK),
    views,
    publisher: fakePublisher(sent),
    // Identity shuffle: swapWith always lands on the current index.
    random: () => 0.9999,
  };
  return {
    sessions,
    views,
    sent,
    get: new GetTrivia({ views }),
    start: new StartTriviaRound(deps),
    answer: new AnswerTrivia(deps),
    next: new NextTrivia(deps),
    reset: new ResetTrivia(deps),
  };
}

const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

/** Both partners pick the same option, so a shared question counts as a match. */
async function answerBoth(rig: ReturnType<typeof setup>, second: number) {
  await rig.answer.execute({ userId: USER_A, optionIndex: 1, now: at(second) });
  return rig.answer.execute({ userId: USER_B, optionIndex: 1, now: at(second + 1) });
}

async function advance(rig: ReturnType<typeof setup>, second: number) {
  await rig.next.execute({ userId: USER_A, now: at(second) });
  return rig.next.execute({ userId: USER_B, now: at(second + 1) });
}

describe('TriviaViews', () => {
  it('starts from the empty lobby for both members', async () => {
    const rig = setup();
    const viewA = await rig.get.execute({ userId: USER_A, now: at(0) });
    expect(viewA.phase).toBe('idle');
    expect(viewA.hasPartner).toBe(true);
    expect(viewA.question).toBeNull();
    expect(viewA.correctIndex).toBeNull();
    expect(viewA.yourScore).toBe(0);
    expect(viewA.partnerScore).toBe(0);
    expect(viewA.yourTotalScore).toBe(0);
    expect(viewA.roundsPlayed).toBe(0);
    expect(viewA.customQuestions).toEqual([]);

    const viewB = await rig.get.execute({ userId: USER_B, now: at(0) });
    expect(viewB).toEqual(viewA);
  });

  it('shows the questions the couple wrote', async () => {
    const sessions = fakeSessions();
    const questions: TriviaQuestionRepository = {
      ...fakeQuestions(BANK),
      listCustomQuestions: async () => [
        {
          id: 'custom-1',
          prompt: 'What is my comfort food?',
          guessPrompt: 'What is my comfort food?',
          options: ['Pasta', 'Soup', 'Rice', 'Toast'],
          correctIndex: 0,
          category: 'aboutMe',
          kind: 'predict',
          revealNote: '',
        },
      ],
    };
    const views = new TriviaViews({
      sessions,
      couples: fakeCouples(linkedHome),
      questions,
    });
    const view = await new GetTrivia({ views }).execute({
      userId: USER_A,
      now: at(0),
    });
    expect(view.customCount).toBe(1);
    expect(view.customQuestions).toEqual([
      {
        id: 'custom-1',
        prompt: 'What is my comfort food?',
        options: ['Pasta', 'Soup', 'Rice', 'Toast'],
      },
    ]);
  });

  it('rejects users without a home', async () => {
    const rig = setup();
    await expect(rig.get.execute({ userId: 'nobody', now: at(0) })).rejects.toThrow(
      'Home not found',
    );
  });

  it('marks a solo home as partnerless', async () => {
    const rig = setup({ home: soloHome });
    const view = await rig.get.execute({ userId: USER_A, now: at(0) });
    expect(view.hasPartner).toBe(false);
  });
});

describe('StartTriviaRound', () => {
  it('deals five questions with the answer hidden from both phones', async () => {
    const rig = setup();
    const view = await rig.start.execute({ userId: USER_A, now: at(0) });
    expect(view.phase).toBe('answering');
    expect(view.totalQuestions).toBe(5);
    expect(view.currentIndex).toBe(0);
    expect(view.question).toEqual({
      prompt: 'Question 1?',
      category: 'ourStory',
      options: ['q1-w1', 'q1-right', 'q1-w2', 'q1-w3'],
      kind: 'shared',
      role: 'shared',
    });
    expect(view.correctIndex).toBeNull();
    expect(view.partnerAnswer).toBeNull();
    expect(view.partnerAnswered).toBe(false);

    const partnerView = await rig.get.execute({ userId: USER_B, now: at(1) });
    expect(partnerView.question).toEqual(view.question);

    expect(rig.sent.length).toBeGreaterThanOrEqual(2);
    expect(rig.sent.every(entry => entry.event === TRIVIA_UPDATE_EVENT)).toBe(true);
  });

  it('refuses a second round while one is running', async () => {
    const rig = setup();
    await rig.start.execute({ userId: USER_A, now: at(0) });
    await expect(rig.start.execute({ userId: USER_B, now: at(1) })).rejects.toThrow(
      'already in progress',
    );
  });

  it('needs a linked partner and a seeded bank', async () => {
    const solo = setup({ home: soloHome });
    await expect(solo.start.execute({ userId: USER_A, now: at(0) })).rejects.toThrow(
      'Link with your partner',
    );

    const empty = setup({ bank: [] });
    await expect(empty.start.execute({ userId: USER_A, now: at(0) })).rejects.toThrow(
      'not available yet',
    );
  });
});

describe('AnswerTrivia', () => {
  it('keeps picks secret until both partners answered, then reveals', async () => {
    const rig = setup();
    await rig.start.execute({ userId: USER_A, now: at(0) });

    const afterA = await rig.answer.execute({
      userId: USER_A,
      optionIndex: 1,
      now: at(1),
    });
    expect(afterA.phase).toBe('answering');
    expect(afterA.youAnswered).toBe(true);
    expect(afterA.partnerAnswered).toBe(false);
    expect(afterA.correctIndex).toBeNull();
    expect(afterA.yourScore).toBe(0);

    const partnerMid = await rig.get.execute({ userId: USER_B, now: at(2) });
    expect(partnerMid.partnerAnswered).toBe(true);
    expect(partnerMid.youAnswered).toBe(false);
    expect(partnerMid.yourAnswer).toBeNull();
    expect(partnerMid.partnerAnswer).toBeNull();

    // A cannot change a locked pick.
    await expect(
      rig.answer.execute({ userId: USER_A, optionIndex: 2, now: at(3) }),
    ).rejects.toThrow('already answered');

    const revealed = await rig.answer.execute({
      userId: USER_B,
      optionIndex: 0,
      now: at(4),
    });
    expect(revealed.phase).toBe('revealed');
    expect(revealed.yourAnswer).toBe(0);
    expect(revealed.partnerAnswer).toBe(1);
    expect(revealed.matched).toBe(false);
    expect(revealed.yourScore).toBe(0);
    expect(revealed.partnerScore).toBe(0);

    const partnerView = await rig.get.execute({ userId: USER_A, now: at(5) });
    expect(partnerView.yourAnswer).toBe(1);
    expect(partnerView.partnerAnswer).toBe(0);
    expect(partnerView.matched).toBe(false);
  });

  it('rejects answers with no live question or out-of-range picks', async () => {
    const rig = setup();
    await expect(
      rig.answer.execute({ userId: USER_A, optionIndex: 0, now: at(0) }),
    ).rejects.toThrow('No question is waiting');

    await rig.start.execute({ userId: USER_A, now: at(1) });
    await expect(
      rig.answer.execute({ userId: USER_A, optionIndex: 9, now: at(2) }),
    ).rejects.toMatchObject({ code: 'INVALID_TRIVIA_ANSWER' });
  });
});

describe('NextTrivia and full rounds', () => {
  it('advances only when both partners tap next', async () => {
    const rig = setup();
    await rig.start.execute({ userId: USER_A, now: at(0) });
    await answerBoth(rig, 1);

    const afterA = await rig.next.execute({ userId: USER_A, now: at(5) });
    expect(afterA.phase).toBe('revealed');
    expect(afterA.youNext).toBe(true);
    expect(afterA.partnerNext).toBe(false);

    const advanced = await rig.next.execute({ userId: USER_B, now: at(6) });
    expect(advanced.phase).toBe('answering');
    expect(advanced.currentIndex).toBe(1);
    expect(advanced.question?.prompt).toBe('Question 2?');
    expect(advanced.correctIndex).toBeNull();
    expect(advanced.youAnswered).toBe(false);
    // `advanced` is B's view (B tapped next last): scores flip viewer-relative.
    expect(advanced.yourScore).toBe(1);
    expect(advanced.partnerScore).toBe(1);
  });

  it('rejects next before the reveal', async () => {
    const rig = setup();
    await rig.start.execute({ userId: USER_A, now: at(0) });
    await expect(rig.next.execute({ userId: USER_A, now: at(1) })).rejects.toThrow(
      'reveal before moving on',
    );
  });

  it('finishes after five reveals, banks the round, and deals again', async () => {
    const rig = setup();
    await rig.start.execute({ userId: USER_A, now: at(0) });
    let second = 1;
    for (let round = 0; round < 5; round += 1) {
      await answerBoth(rig, second);
      second += 10;
      await advance(rig, second);
      second += 10;
    }
    const finished = await rig.get.execute({ userId: USER_A, now: at(second) });
    expect(finished.phase).toBe('finished');
    expect(finished.roundsPlayed).toBe(1);
    expect(finished.yourScore).toBe(5);
    expect(finished.partnerScore).toBe(5);
    expect(finished.yourTotalScore).toBe(5);
    expect(finished.partnerTotalScore).toBe(5);
    expect(finished.matchedCount).toBe(5);
    expect(finished.history).toHaveLength(1);
    expect(finished.streak).toBe(1);
    // The last reveal stays visible on the results screen.
    expect(finished.question?.prompt).toBe('Question 5?');

    const again = await rig.start.execute({ userId: USER_B, now: at(second + 1) });
    expect(again.phase).toBe('answering');
    expect(again.currentIndex).toBe(0);
    expect(again.yourScore).toBe(0);
    expect(again.yourTotalScore).toBe(5);
    expect(again.partnerTotalScore).toBe(5);
    expect(again.roundsPlayed).toBe(1);
  });
});

describe('ResetTrivia', () => {
  it('abandons the round to the lobby but keeps totals', async () => {
    const rig = setup();
    await rig.start.execute({ userId: USER_A, now: at(0) });
    await answerBoth(rig, 1);

    const reset = await rig.reset.execute({ userId: USER_B, now: at(10) });
    expect(reset.phase).toBe('idle');
    expect(reset.question).toBeNull();
    // Reset ran as B, so B's total is the viewer's: A banked the point.
    expect(reset.yourTotalScore).toBe(1);
    expect(reset.partnerTotalScore).toBe(1);
    expect(reset.roundsPlayed).toBe(0);
  });
});

describe('domain helpers', () => {
  it('shuffles options into a permutation and tracks the correct slot', () => {
    const dealt = pickRoundQuestions(BANK, () => 0, 5);
    expect(dealt).toHaveLength(5);
    for (const question of dealt) {
      expect([...question.options].sort()).toEqual(
        [...BANK.find(entry => entry.id === question.questionId)!.options].sort(),
      );
      expect(question.options).toHaveLength(4);
      expect(question.kind).toBe('shared');
    }
  });

  it('validates answer indexes against the option count', () => {
    expect(assertValidTriviaAnswer(0, 4)).toBe(0);
    expect(assertValidTriviaAnswer(3, 4)).toBe(3);
    for (const bad of [-1, 4, 1.5, Number.NaN]) {
      expect(() => assertValidTriviaAnswer(bad, 4)).toThrow(
        expect.objectContaining({ code: 'INVALID_TRIVIA_ANSWER' }),
      );
    }
  });
});
