import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type {
  TelepathyPromptRepository,
  TelepathySessionRepository,
} from '@/modules/couples/domain/repositories/telepathy-repository';
import {
  entriesMatch,
  normalizeTelepathyEntry,
  telepathyMatchKey,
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

const BANK: TelepathyPromptRecord[] = [
  { id: 'p-1', text: 'First fruit that pops into your head', category: 'First Thought' },
  { id: 'p-2', text: 'A colour that feels like Sunday morning', category: 'First Thought' },
  { id: 'p-3', text: 'Name a midnight craving', category: 'Food & Mood' },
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
  const views = new TelepathyViews({ sessions, couples });
  const mutationDeps = {
    sessions,
    prompts: new FakePrompts(options.bank ?? BANK),
    views,
    publisher,
    random: options.random,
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

describe('entry normalization and matching', () => {
  it('tidies whitespace but keeps the display form', () => {
    expect(normalizeTelepathyEntry('  hello   world ')).toBe('hello world');
    expect(() => normalizeTelepathyEntry('   ')).toThrow(/characters/);
    expect(() => normalizeTelepathyEntry('x'.repeat(61))).toThrow(/characters/);
    expect(() => normalizeTelepathyEntry(42)).toThrow(/must be text/);
  });

  it('compares forgivingly: case, punctuation, articles', () => {
    expect(telepathyMatchKey('The Mango!')).toBe('mango');
    expect(entriesMatch('a cat', 'CAT')).toBe(true);
    expect(entriesMatch('mango', 'banana')).toBe(false);
    expect(entriesMatch(null, 'mango')).toBe(false);
    expect(entriesMatch('  ', 'x')).toBe(false);
  });
});

describe('StartTelepathy', () => {
  it('deals the same prompt to both partners', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    const viewA = await rig.start.execute({ userId: USER_A, now: NOW });
    expect(viewA.phase).toBe('answering');
    expect(viewA.prompt?.text).toBe(BANK[0]!.text);
    const viewB = await rig.get.execute({ userId: USER_B, now: NOW });
    expect(viewB.prompt?.text).toBe(BANK[0]!.text);
    expect(viewB.youAnswered).toBe(false);
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: TELEPATHY_UPDATE_EVENT }),
    );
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
  it('keeps entries secret until both are in', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, now: NOW });

    const afterA = await rig.submit.execute({
      userId: USER_A,
      entry: 'Mango',
      now: at(1000),
    });
    expect(afterA.phase).toBe('answering');
    expect(afterA.yourEntry).toBe('Mango');
    expect(afterA.youAnswered).toBe(true);
    expect(afterA.partnerAnswered).toBe(false);
    expect(afterA.matched).toBeNull();

    const viewB = await rig.get.execute({ userId: USER_B, now: at(2000) });
    expect(viewB.partnerAnswered).toBe(true);
    expect(viewB.partnerEntry).toBeNull();
    expect(viewB.yourEntry).toBeNull();
  });

  it('reveals a forgiving match and grows the streak', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({ userId: USER_A, entry: 'Mango', now: at(1000) });
    const revealed = await rig.submit.execute({
      userId: USER_B,
      entry: '  mango! ',
      now: at(2000),
    });
    expect(revealed.phase).toBe('revealed');
    expect(revealed.matched).toBe(true);
    expect(revealed.yourEntry).toBe('mango!');
    expect(revealed.partnerEntry).toBe('Mango');
    expect(revealed.roundsPlayed).toBe(1);
    expect(revealed.matches).toBe(1);
    expect(revealed.currentStreak).toBe(1);
    expect(revealed.bestStreak).toBe(1);

    const viewA = await rig.get.execute({ userId: USER_A, now: at(3000) });
    expect(viewA.partnerEntry).toBe('mango!');
    expect(viewA.matched).toBe(true);
  });

  it('reveals a mismatch without growing the counters', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({ userId: USER_A, entry: 'mango', now: at(1000) });
    const revealed = await rig.submit.execute({
      userId: USER_B,
      entry: 'banana',
      now: at(2000),
    });
    expect(revealed.matched).toBe(false);
    expect(revealed.matches).toBe(0);
    expect(revealed.currentStreak).toBe(0);
    expect(revealed.bestStreak).toBe(0);
    expect(revealed.roundsPlayed).toBe(1);
  });

  it('guards double submits and wrong phases', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await expect(
      rig.submit.execute({ userId: USER_A, entry: 'mango', now: NOW }),
    ).rejects.toBeInstanceOf(ConflictError);

    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({ userId: USER_A, entry: 'mango', now: at(1000) });
    await expect(
      rig.submit.execute({ userId: USER_A, entry: 'apple', now: at(2000) }),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      rig.submit.execute({ userId: USER_B, entry: '   ', now: at(3000) }),
    ).rejects.toThrow(/characters/);
  });
});

describe('next prompt and reset', () => {
  async function playMatch(rig: ReturnType<typeof makeRig>) {
    await rig.start.execute({ userId: USER_A, now: NOW });
    await rig.submit.execute({ userId: USER_A, entry: 'mango', now: at(1000) });
    await rig.submit.execute({ userId: USER_B, entry: 'Mango', now: at(2000) });
  }

  it('needs both nexts, then deals a different prompt', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0.99 });
    await playMatch(rig);
    const firstPrompt = (await rig.get.execute({ userId: USER_A, now: at(2500) })).prompt;

    const afterOne = await rig.next.execute({ userId: USER_A, now: at(3000) });
    expect(afterOne.phase).toBe('revealed');
    expect(afterOne.youNext).toBe(true);
    expect(afterOne.partnerNext).toBe(false);

    const afterBoth = await rig.next.execute({ userId: USER_B, now: at(4000) });
    expect(afterBoth.phase).toBe('answering');
    expect(afterBoth.prompt?.text).not.toBe(firstPrompt?.text);
    expect(afterBoth.youAnswered).toBe(false);
    expect(afterBoth.yourEntry).toBeNull();
    // Stats survive the advance.
    expect(afterBoth.matches).toBe(1);
    expect(afterBoth.currentStreak).toBe(1);
  });

  it('refuses next before a reveal', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await rig.start.execute({ userId: USER_A, now: NOW });
    await expect(rig.next.execute({ userId: USER_A, now: at(1000) })).rejects.toBeInstanceOf(
      ConflictError,
    );
  });

  it('reset returns to the lobby keeping stats', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await playMatch(rig);
    const view = await rig.reset.execute({ userId: USER_B, now: at(5000) });
    expect(view.phase).toBe('idle');
    expect(view.prompt).toBeNull();
    expect(view.matches).toBe(1);
    expect(view.roundsPlayed).toBe(1);
    expect(view.currentStreak).toBe(1);
  });

  it('a mismatch after a match resets the streak but keeps the best', async () => {
    const rig = makeRig({ home: linkedHome, random: () => 0 });
    await playMatch(rig);
    await rig.next.execute({ userId: USER_A, now: at(3000) });
    await rig.next.execute({ userId: USER_B, now: at(4000) });
    await rig.submit.execute({ userId: USER_B, entry: 'sunshine', now: at(5000) });
    const revealed = await rig.submit.execute({
      userId: USER_A,
      entry: 'moonlight',
      now: at(6000),
    });
    expect(revealed.matched).toBe(false);
    expect(revealed.matches).toBe(1);
    expect(revealed.currentStreak).toBe(0);
    expect(revealed.bestStreak).toBe(1);
    expect(revealed.roundsPlayed).toBe(2);
  });
});
