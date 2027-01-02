import {
  AcceptDecision,
  AddDecisionIdea,
  AskDecision,
  DECIDE_UPDATE_EVENT,
  DecisionViews,
  DeleteDecisionIdea,
  FreshDecideRound,
  GetDecideHistory,
  GetDecisionView,
  ResetDecision,
  SpinDecision,
  type DecideView,
} from '@/modules/couples/application/use-cases/decision';
import type {
  DecisionIdeaRecord,
  DecisionSpinEventRecord,
  DecisionStateRecord,
} from '@/modules/couples/domain/decision';
import type { DecisionRepository } from '@/modules/couples/domain/repositories/decision-repository';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

const NOW = new Date('2026-12-12T10:00:00Z');
const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-333333333333';

const home = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

function fakeDecisions(): DecisionRepository {
  const ideas = new Map<string, DecisionIdeaRecord>();
  const spinEvents: DecisionSpinEventRecord[] = [];
  let state: DecisionStateRecord | null = null;
  return {
    insertIdea: async (record) => {
      ideas.set(record.id, record);
    },
    listIdeasByHomeId: async (homeId) =>
      [...ideas.values()]
        .filter((idea) => idea.homeId === homeId)
        .sort(
          (a, b) =>
            a.createdAt.getTime() - b.createdAt.getTime() ||
            a.id.localeCompare(b.id),
        ),
    findIdeaById: async (id) => ideas.get(id) ?? null,
    deleteIdeaById: async (id) => {
      ideas.delete(id);
    },
    markIdeaRevealed: async (id, at) => {
      const idea = ideas.get(id);
      if (idea) {
        ideas.set(id, { ...idea, revealedAt: at, updatedAt: at });
      }
    },
    deleteIdeasByHomeId: async (homeId) => {
      for (const [id, idea] of ideas) {
        if (idea.homeId === homeId) {
          ideas.delete(id);
        }
      }
    },
    findStateByHomeId: async (homeId) =>
      state?.homeId === homeId ? state : null,
    upsertState: async (record) => {
      state = record;
    },
    deleteStateByHomeId: async (homeId) => {
      if (state?.homeId === homeId) {
        state = null;
      }
    },
    insertSpinEvent: async (record) => {
      spinEvents.push(record);
    },
    listSpinEventsByHomeId: async (homeId, input) => {
      const sorted = spinEvents
        .filter((row) => row.homeId === homeId)
        .sort(
          (a, b) =>
            b.settledAt.getTime() - a.settledAt.getTime() ||
            b.id.localeCompare(a.id),
        );
      const cursorIndex =
        input.beforeSettledAt && input.beforeId
          ? sorted.findIndex(
              (row) =>
                row.settledAt.getTime() === input.beforeSettledAt!.getTime() &&
                row.id === input.beforeId,
            )
          : -1;
      const start = cursorIndex >= 0 ? cursorIndex + 1 : 0;
      return sorted.slice(start, start + input.limit);
    },
    deleteSpinEventsByHomeId: async (homeId) => {
      for (let i = spinEvents.length - 1; i >= 0; i -= 1) {
        if (spinEvents[i]!.homeId === homeId) {
          spinEvents.splice(i, 1);
        }
      }
    },
  };
}

function fakeCouples(): CoupleRepository {
  return {
    findActiveForUser: async (userId: string) =>
      userId === USER_A || userId === USER_B ? home : null,
  } as unknown as CoupleRepository;
}

interface SentView {
  userId: string;
  event: string;
  view: DecideView;
}

function fakePublisher(sent: SentView[]): RealtimePublisher {
  return {
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, view: payload as DecideView });
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
}

function setup(random: () => number = () => 0.99) {
  const decisions = fakeDecisions();
  const views = new DecisionViews({ decisions, couples: fakeCouples() });
  const sent: SentView[] = [];
  const publisher = fakePublisher(sent);
  const deps = { decisions, views, publisher };
  return {
    decisions,
    views,
    sent,
    addIdea: new AddDecisionIdea(deps),
    deleteIdea: new DeleteDecisionIdea(deps),
    ask: new AskDecision(deps),
    accept: new AcceptDecision(deps),
    spin: new SpinDecision({ ...deps, random }),
    reset: new ResetDecision(deps),
    fresh: new FreshDecideRound(deps),
    getView: new GetDecisionView({ views }),
    history: new GetDecideHistory({ decisions, views }),
  };
}

const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

async function seedPair(rig: ReturnType<typeof setup>) {
  await rig.addIdea.execute({ userId: USER_A, title: 'Cook at home', now: at(0) });
  const view = await rig.addIdea.execute({
    userId: USER_B,
    title: 'Night walk',
    now: at(1),
  });
  return view;
}

describe('AddDecisionIdea secrecy', () => {
  it('keeps partner titles hidden until revealed, in both views', async () => {
    const rig = setup();
    await seedPair(rig);

    const mine = await rig.getView.execute({ userId: USER_A });
    expect(mine.ideas).toHaveLength(2);
    expect(mine.ideas[0]).toMatchObject({ title: 'Cook at home', mine: true });
    expect(mine.ideas[1]).toMatchObject({ title: null, mine: false, revealed: false });

    const theirs = await rig.getView.execute({ userId: USER_B });
    expect(theirs.ideas[1]).toMatchObject({ title: 'Night walk', mine: true });
    expect(theirs.ideas[0]).toMatchObject({ title: null, mine: false });

    // Every mutation pushed a viewer-relative view to both members.
    expect(rig.sent.length).toBeGreaterThanOrEqual(4);
    expect(rig.sent.every((entry) => entry.event === DECIDE_UPDATE_EVENT)).toBe(true);
    const lastForA = [...rig.sent].reverse().find((entry) => entry.userId === USER_A);
    expect(lastForA?.view.ideas[1]?.title).toBeNull();
  });

  it('trims titles and rejects empty or over-long ones', async () => {
    const rig = setup();
    const view = await rig.addIdea.execute({
      userId: USER_A,
      title: '  Pizza night  ',
      now: NOW,
    });
    expect(view.ideas[0]?.title).toBe('Pizza night');
    await expect(
      rig.addIdea.execute({ userId: USER_A, title: '   ', now: NOW }),
    ).rejects.toThrow('between 1 and 120');
    await expect(
      rig.addIdea.execute({
        userId: USER_A,
        title: 'x'.repeat(121),
        now: NOW,
      }),
    ).rejects.toThrow('between 1 and 120');
  });

  it('throws when the caller has no home', async () => {
    const rig = setup();
    await expect(
      rig.addIdea.execute({ userId: 'nobody', title: 'Solo', now: NOW }),
    ).rejects.toThrow('Home not found');
  });
});

describe('ask/accept ceremony', () => {
  it('enforces one pending ask and partner-only acceptance', async () => {
    const rig = setup();
    await seedPair(rig);

    await expect(rig.accept.execute({ userId: USER_B, now: NOW })).rejects.toThrow(
      'no pending',
    );

    const asked = await rig.ask.execute({ userId: USER_A, kind: 'spin', now: NOW });
    expect(asked.ask).toEqual({ kind: 'spin', byMe: true, accepted: false });
    const partnerView = await rig.getView.execute({ userId: USER_B });
    expect(partnerView.ask).toEqual({ kind: 'spin', byMe: false, accepted: false });

    await expect(rig.accept.execute({ userId: USER_A, now: NOW })).rejects.toThrow(
      'cannot accept your own ask',
    );
    await expect(
      rig.ask.execute({ userId: USER_B, kind: 'spin', now: NOW }),
    ).rejects.toThrow('already pending');

    // Re-asking the same thing is a harmless no-op.
    const again = await rig.ask.execute({ userId: USER_A, kind: 'spin', now: NOW });
    expect(again.ask).toEqual({ kind: 'spin', byMe: true, accepted: false });

    const accepted = await rig.accept.execute({ userId: USER_B, now: NOW });
    // From the accepter's phone the ask is not theirs; from the asker's it is.
    expect(accepted.ask).toEqual({ kind: 'spin', byMe: false, accepted: true });
    const askerView = await rig.getView.execute({ userId: USER_A });
    expect(askerView.ask).toEqual({ kind: 'spin', byMe: true, accepted: true });
  });

  it('lets a reset ask pre-empt a spin ask', async () => {
    const rig = setup();
    await seedPair(rig);
    await rig.ask.execute({ userId: USER_A, kind: 'spin', now: NOW });
    const view = await rig.ask.execute({ userId: USER_B, kind: 'reset', now: NOW });
    expect(view.ask).toEqual({ kind: 'reset', byMe: true, accepted: false });
  });
});

describe('SpinDecision', () => {
  it('picks server-side, reveals the winner to both, and clears the ask', async () => {
    const rig = setup(() => 0.99);
    const seeded = await seedPair(rig);
    const winnerId = seeded.ideas[1]!.id;

    await rig.ask.execute({ userId: USER_A, kind: 'spin', now: at(2) });
    await rig.accept.execute({ userId: USER_B, now: at(3) });
    const settled = await rig.spin.execute({ userId: USER_B, now: at(4) });

    expect(settled.lastWinnerId).toBe(winnerId);
    expect(settled.spinRound).toBe(1);
    expect(settled.ask).toBeNull();
    // B's idea is now revealed to A as well.
    expect(settled.ideas[1]).toMatchObject({ title: 'Night walk', revealed: true });

    const partnerSettled = rig.sent
      .filter((entry) => entry.userId === USER_A)
      .at(-1)?.view;
    expect(partnerSettled?.lastWinnerId).toBe(winnerId);
    expect(partnerSettled?.ideas[1]?.title).toBe('Night walk');

    // The ask is consumed: spinning again needs a fresh ask/accept.
    await expect(rig.spin.execute({ userId: USER_A, now: NOW })).rejects.toThrow(
      'accepted ask first',
    );
  });

  it('refuses to spin without acceptance or with fewer than two ideas', async () => {
    const rig = setup();
    await rig.addIdea.execute({ userId: USER_A, title: 'Only one', now: NOW });
    await rig.ask.execute({ userId: USER_A, kind: 'spin', now: NOW });
    await expect(rig.spin.execute({ userId: USER_B, now: NOW })).rejects.toThrow(
      'accepted ask first',
    );
    await rig.accept.execute({ userId: USER_B, now: NOW });
    await expect(rig.spin.execute({ userId: USER_B, now: NOW })).rejects.toThrow(
      'at least two ideas',
    );
  });
});

describe('ResetDecision and DeleteDecisionIdea', () => {
  it('reset clears the winner but keeps revealed titles revealed', async () => {
    const rig = setup(() => 0.99);
    await seedPair(rig);
    await rig.ask.execute({ userId: USER_A, kind: 'spin', now: at(2) });
    await rig.accept.execute({ userId: USER_B, now: at(3) });
    await rig.spin.execute({ userId: USER_A, now: at(4) });

    await expect(rig.reset.execute({ userId: USER_A, now: NOW })).rejects.toThrow(
      'accepted ask first',
    );
    await rig.ask.execute({ userId: USER_A, kind: 'reset', now: at(5) });
    await rig.accept.execute({ userId: USER_B, now: at(6) });
    const view = await rig.reset.execute({ userId: USER_B, now: at(7) });

    expect(view.lastWinnerId).toBeNull();
    expect(view.spinRound).toBe(1);
    expect(view.ideas[1]).toMatchObject({ title: 'Night walk', revealed: true });
  });

  it('only the author can delete an idea, and deleting the winner clears it', async () => {
    const rig = setup(() => 0.99);
    const seeded = await seedPair(rig);
    const partnerIdeaId = seeded.ideas[1]!.id;
    const myIdeaId = seeded.ideas[0]!.id;

    await expect(
      rig.deleteIdea.execute({ userId: USER_B, ideaId: myIdeaId, now: NOW }),
    ).rejects.toThrow('Idea not found');

    await rig.ask.execute({ userId: USER_A, kind: 'spin', now: at(2) });
    await rig.accept.execute({ userId: USER_B, now: at(3) });
    await rig.spin.execute({ userId: USER_A, now: at(4) });

    const view = await rig.deleteIdea.execute({
      userId: USER_B,
      ideaId: partnerIdeaId,
      now: at(5),
    });
    expect(view.lastWinnerId).toBeNull();
    expect(view.ideas).toHaveLength(1);
    expect(view.ideas[0]?.id).toBe(myIdeaId);
  });
});

describe('GetDecisionView', () => {
  it('starts empty before anyone participates', async () => {
    const rig = setup();
    await expect(rig.getView.execute({ userId: USER_A })).resolves.toEqual({
      ideas: [],
      ask: null,
      lastWinnerId: null,
      spinRound: 0,
    });
  });
});

describe('FreshDecideRound', () => {
  it('clears ideas and the winner after a settled spin, and keeps history', async () => {
    const rig = setup(() => 0.99);
    await seedPair(rig);
    await rig.ask.execute({ userId: USER_A, kind: 'spin', now: at(2) });
    await rig.accept.execute({ userId: USER_B, now: at(3) });
    await rig.spin.execute({ userId: USER_B, now: at(4) });

    const view = await rig.fresh.execute({ userId: USER_A, now: at(5) });
    expect(view.ideas).toEqual([]);
    expect(view.lastWinnerId).toBeNull();
    expect(view.ask).toBeNull();
    expect(view.spinRound).toBe(1);

    const history = await rig.history.execute({ userId: USER_A });
    expect(history.items).toHaveLength(1);
    expect(history.items[0]?.winnerTitle).toBe('Night walk');
    expect(history.items[0]?.options).toEqual([
      { title: 'Cook at home', byMe: true, won: false },
      { title: 'Night walk', byMe: false, won: true },
    ]);
  });

  it('leaves an unfinished round alone', async () => {
    const rig = setup();
    await seedPair(rig);
    const view = await rig.fresh.execute({ userId: USER_A, now: NOW });
    expect(view.ideas).toHaveLength(2);
    expect(view.lastWinnerId).toBeNull();
  });
});

describe('GetDecideHistory', () => {
  it('records each settled spin newest-first with viewer-relative flags', async () => {
    const rig = setup(() => 0.99);
    await seedPair(rig);
    await rig.ask.execute({ userId: USER_A, kind: 'spin', now: at(2) });
    await rig.accept.execute({ userId: USER_B, now: at(3) });
    await rig.spin.execute({ userId: USER_B, now: at(4) });

    const history = await rig.history.execute({ userId: USER_A });
    expect(history.nextCursor).toBeNull();
    expect(history.items).toHaveLength(1);
    expect(history.items[0]).toMatchObject({
      spinRound: 1,
      winnerTitle: 'Night walk',
      winnerByMe: false,
      spunByMe: false,
    });
    expect(history.items[0]?.options).toEqual([
      { title: 'Cook at home', byMe: true, won: false },
      { title: 'Night walk', byMe: false, won: true },
    ]);
    expect(history.items[0]?.settledAt).toBe(at(4).toISOString());

    const partnerHistory = await rig.history.execute({ userId: USER_B });
    expect(partnerHistory.items[0]).toMatchObject({
      winnerByMe: true,
      spunByMe: true,
    });
  });
});
