import {
  RelayWalkieSignal,
  SetWalkiePresence,
  WALKIE_PRESENCE_EVENT,
  WALKIE_SIGNAL_EVENT,
  type WalkieSignalMessage,
} from '@/modules/couples/application/use-cases/walkie';
import { walkieSignalPayloadSchema } from '@/modules/couples/presentation/validators/couple.validators';
import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import type { HomeRecord } from '@/modules/couples/domain/types';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const HOME_ID = '33333333-3333-4333-8333-8333-333333333333';

const linkedHome = {
  id: HOME_ID,
  status: 'linked',
  creatorId: USER_A,
  invitedId: USER_B,
} as unknown as HomeRecord;

const soloHome = {
  id: HOME_ID,
  status: 'pending',
  creatorId: USER_A,
  invitedId: null,
} as unknown as HomeRecord;

interface SentMessage {
  userId: string;
  event: string;
  payload: unknown;
}

function fakeCouples(home: HomeRecord | null): CoupleRepository {
  return {
    findActiveForUser: async (userId: string) =>
      home && (userId === USER_A || userId === USER_B) ? home : null,
  } as unknown as CoupleRepository;
}

function fakePublisher(sent: SentMessage[]): RealtimePublisher {
  return {
    toUser: (userId: string, event: string, payload: unknown) => {
      sent.push({ userId, event, payload });
    },
    toHome: () => undefined,
  } as unknown as RealtimePublisher;
}

function setup(home: HomeRecord | null = linkedHome) {
  const sent: SentMessage[] = [];
  const deps = { couples: fakeCouples(home), publisher: fakePublisher(sent) };
  return {
    sent,
    setPresence: new SetWalkiePresence(deps),
    relaySignal: new RelayWalkieSignal(deps),
  };
}

describe('SetWalkiePresence', () => {
  it('announces join and leave to the partner only', async () => {
    const rig = setup();
    const joined = await rig.setPresence.execute({ userId: USER_A, present: true });
    expect(joined).toEqual({ delivered: true });
    expect(rig.sent).toEqual([
      {
        userId: USER_B,
        event: WALKIE_PRESENCE_EVENT,
        payload: { userId: USER_A, present: true },
      },
    ]);

    await rig.setPresence.execute({ userId: USER_B, present: false });
    expect(rig.sent.at(-1)).toEqual({
      userId: USER_A,
      event: WALKIE_PRESENCE_EVENT,
      payload: { userId: USER_B, present: false },
    });
  });

  it('rejects users without a home or link', async () => {
    const rig = setup();
    await expect(
      rig.setPresence.execute({ userId: 'nobody', present: true }),
    ).rejects.toThrow('Home not found');

    const solo = setup(soloHome);
    await expect(
      solo.setPresence.execute({ userId: USER_A, present: true }),
    ).rejects.toThrow('Link with your partner before using the walkie-talkie');
    expect(solo.sent).toHaveLength(0);
  });
});

describe('RelayWalkieSignal', () => {
  it('forwards offer, answer, and ICE candidates with the sender injected', async () => {
    const rig = setup();
    await rig.relaySignal.execute({
      userId: USER_A,
      signal: { type: 'offer', sdp: 'v=0 offer-from-a' },
    });
    await rig.relaySignal.execute({
      userId: USER_B,
      signal: { type: 'answer', sdp: 'v=0 answer-from-b' },
    });
    await rig.relaySignal.execute({
      userId: USER_A,
      signal: {
        type: 'candidate',
        candidate: { candidate: 'candidate:1 1 udp 2122260223 192.168.1.5 5000 typ host', sdpMid: '0', sdpMLineIndex: 0 },
      },
    });
    await rig.relaySignal.execute({
      userId: USER_B,
      signal: { type: 'candidate', candidate: null },
    });

    expect(rig.sent).toEqual([
      {
        userId: USER_B,
        event: WALKIE_SIGNAL_EVENT,
        payload: { type: 'offer', sdp: 'v=0 offer-from-a', fromUserId: USER_A },
      },
      {
        userId: USER_A,
        event: WALKIE_SIGNAL_EVENT,
        payload: { type: 'answer', sdp: 'v=0 answer-from-b', fromUserId: USER_B },
      },
      {
        userId: USER_B,
        event: WALKIE_SIGNAL_EVENT,
        payload: {
          type: 'candidate',
          candidate: {
            candidate: 'candidate:1 1 udp 2122260223 192.168.1.5 5000 typ host',
            sdpMid: '0',
            sdpMLineIndex: 0,
          },
          fromUserId: USER_A,
        },
      },
      {
        userId: USER_A,
        event: WALKIE_SIGNAL_EVENT,
        payload: { type: 'candidate', candidate: null, fromUserId: USER_B },
      },
    ]);
  });

  it('rejects malformed signals before relaying', async () => {
    const rig = setup();
    const bad: WalkieSignalMessage[] = [
      { type: 'offer', sdp: '' },
      { type: 'answer', sdp: 'x'.repeat(20_001) },
    ];
    for (const signal of bad) {
      await expect(rig.relaySignal.execute({ userId: USER_A, signal })).rejects.toThrow(
        'Request validation failed',
      );
    }
    await expect(
      rig.relaySignal.execute({
        userId: USER_A,
        signal: { type: 'candidate', candidate: { candidate: 'x'.repeat(1_001) } },
      }),
    ).rejects.toThrow('Request validation failed');
    await expect(
      rig.relaySignal.execute({
        userId: USER_A,
        signal: { type: 'bogus' } as unknown as WalkieSignalMessage,
      }),
    ).rejects.toThrow('Request validation failed');
    expect(rig.sent).toHaveLength(0);
  });

  it('rejects users without a home', async () => {
    const rig = setup();
    await expect(
      rig.relaySignal.execute({
        userId: 'nobody',
        signal: { type: 'offer', sdp: 'v=0' },
      }),
    ).rejects.toThrow('Home not found');
    expect(rig.sent).toHaveLength(0);
  });
});

describe('walkieSignalPayloadSchema', () => {
  it('accepts offer/answer/candidate payloads', () => {
    expect(
      walkieSignalPayloadSchema.parse({ type: 'offer', sdp: 'v=0' }),
    ).toEqual({ type: 'offer', sdp: 'v=0' });
    expect(
      walkieSignalPayloadSchema.parse({ type: 'candidate', candidate: null }),
    ).toEqual({ type: 'candidate', candidate: null });
    expect(
      walkieSignalPayloadSchema.parse({
        type: 'candidate',
        candidate: { candidate: 'candidate:x', sdpMid: null, sdpMLineIndex: null },
      }),
    ).toEqual({
      type: 'candidate',
      candidate: { candidate: 'candidate:x', sdpMid: null, sdpMLineIndex: null },
    });
  });

  it('rejects unknown types, extra keys, and oversized fields', () => {
    expect(() => walkieSignalPayloadSchema.parse({ type: 'bogus', sdp: 'x' })).toThrow();
    expect(() =>
      walkieSignalPayloadSchema.parse({ type: 'offer', sdp: 'x', extra: 1 }),
    ).toThrow();
    expect(() =>
      walkieSignalPayloadSchema.parse({ type: 'offer', sdp: 'x'.repeat(20_001) }),
    ).toThrow();
    expect(() =>
      walkieSignalPayloadSchema.parse({
        type: 'candidate',
        candidate: { candidate: 'x'.repeat(1_001) },
      }),
    ).toThrow();
  });
});
