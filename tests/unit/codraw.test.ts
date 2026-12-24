import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { CoDrawSessionRepository } from '@/modules/couples/domain/repositories/codraw-repository';
import type { CoDrawSessionRecord } from '@/modules/couples/domain/codraw';
import type { HomeRecord } from '@/modules/couples/domain/types';
import {
  AddCoDrawStroke,
  ClearCoDraw,
  CoDrawPresence,
  CoDrawViews,
  GetCoDraw,
  RelayCoDrawLive,
  SetCoDrawPresence,
  UndoCoDrawStroke,
  CODRAW_LIVE_EVENT,
  CODRAW_UPDATE_EVENT,
} from '@/modules/couples/application/use-cases/codraw';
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

const strokeA = {
  id: 'stroke-a',
  color: '#FF6B6B',
  width: 6,
  points: [
    { x: 10, y: 10 },
    { x: 40, y: 50 },
  ],
};

const strokeB = {
  id: 'stroke-b',
  color: '#8E54F8',
  width: 3,
  points: [
    { x: 80, y: 20 },
    { x: 90, y: 70 },
  ],
};

class FakeSessions implements CoDrawSessionRepository {
  byHome = new Map<string, CoDrawSessionRecord>();

  async findSessionByHomeId(homeId: string): Promise<CoDrawSessionRecord | null> {
    return this.byHome.get(homeId) ?? null;
  }

  async upsertSession(record: CoDrawSessionRecord): Promise<void> {
    this.byHome.set(record.homeId, record);
  }

  async deleteByHomeId(homeId: string): Promise<void> {
    this.byHome.delete(homeId);
  }
}

function makeRig(options: { home: HomeRecord | null }) {
  const sessions = new FakeSessions();
  const presence = new CoDrawPresence();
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
  const views = new CoDrawViews({ sessions, couples, presence });
  const deps = { sessions, views, publisher };
  return {
    sessions,
    presence,
    sent,
    get: new GetCoDraw({ views }),
    add: new AddCoDrawStroke(deps),
    undo: new UndoCoDrawStroke(deps),
    clear: new ClearCoDraw(deps),
    setPresence: new SetCoDrawPresence({ couples, presence, publisher, views }),
    live: new RelayCoDrawLive({ couples, publisher }),
  };
}

describe('shared canvas', () => {
  it('lets both partners add strokes and see the same board', async () => {
    const rig = makeRig({ home: linkedHome });
    const afterA = await rig.add.execute({ userId: USER_A, stroke: strokeA, now: NOW });
    expect(afterA.strokes).toHaveLength(1);
    expect(afterA.strokes[0]?.mine).toBe(true);

    const afterB = await rig.add.execute({
      userId: USER_B,
      stroke: strokeB,
      now: NOW,
    });
    expect(afterB.strokes).toHaveLength(2);
    expect(afterB.strokes[0]?.mine).toBe(false);
    expect(afterB.strokes[1]?.mine).toBe(true);

    const viewA = await rig.get.execute({ userId: USER_A });
    expect(viewA.strokes.map(stroke => stroke.id)).toEqual(['stroke-a', 'stroke-b']);
    expect(viewA.strokes[1]?.mine).toBe(false);
    expect(rig.sent).toContainEqual(
      expect.objectContaining({ userId: USER_B, event: CODRAW_UPDATE_EVENT }),
    );
  });

  it('undoes only the caller last stroke and can clear the board', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.add.execute({ userId: USER_A, stroke: strokeA, now: NOW });
    await rig.add.execute({ userId: USER_B, stroke: strokeB, now: NOW });
    const undone = await rig.undo.execute({ userId: USER_A, now: NOW });
    expect(undone.strokes.map(stroke => stroke.id)).toEqual(['stroke-b']);
    const cleared = await rig.clear.execute({ userId: USER_B, now: NOW });
    expect(cleared.strokes).toEqual([]);
    expect(cleared.revision).toBe(4);
  });

  it('refuses unlinked drawing, bad strokes, and unknown users', async () => {
    const pending = makeRig({ home: pendingHome });
    await expect(
      pending.add.execute({ userId: USER_A, stroke: strokeA, now: NOW }),
    ).rejects.toBeInstanceOf(ConflictError);

    const rig = makeRig({ home: linkedHome });
    await expect(
      rig.add.execute({
        userId: USER_A,
        stroke: { ...strokeA, color: 'red' },
        now: NOW,
      }),
    ).rejects.toThrow(/color/);
    await expect(rig.get.execute({ userId: USER_C })).rejects.toThrow(/Home not found/);
  });
});

describe('live relay and presence', () => {
  it('relays an in-progress stroke to the partner only', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.live.execute({ userId: USER_A, stroke: strokeA });
    expect(rig.sent).toEqual([
      {
        userId: USER_B,
        event: CODRAW_LIVE_EVENT,
        payload: {
          color: '#FF6B6B',
          width: 6,
          points: strokeA.points,
          fromUserId: USER_A,
        },
      },
    ]);
  });

  it('marks the partner present on the board', async () => {
    const rig = makeRig({ home: linkedHome });
    await rig.setPresence.execute({ userId: USER_B, present: true });
    const viewA = await rig.get.execute({ userId: USER_A });
    expect(viewA.partnerPresent).toBe(true);
  });
});
