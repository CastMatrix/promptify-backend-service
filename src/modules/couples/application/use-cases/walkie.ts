import type { CoupleRepository } from '@/modules/couples/domain/repositories/couple-repository';
import { partnerIdOf, type HomeRecord } from '@/modules/couples/domain/types';
import { ConflictError, NotFoundError, ValidationError } from '@/shared/errors/app-error';
import type { RealtimePublisher } from '@/modules/vinyl/application/ports';

export const WALKIE_PRESENCE_EVENT = 'walkie:presence';
export const WALKIE_SIGNAL_EVENT = 'walkie:signal';

const SDP_MAX_LENGTH = 20_000;
const ICE_CANDIDATE_MAX_LENGTH = 1_000;

/** One ICE candidate as relayed between the two phones (null = end-of-candidates). */
export interface WalkieIceCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
  usernameFragment?: string;
}

/** A single WebRTC negotiation message. Clients never name their peer; the server derives it. */
export type WalkieSignalMessage =
  | { type: 'offer'; sdp: string }
  | { type: 'answer'; sdp: string }
  | { type: 'candidate'; candidate: WalkieIceCandidate | null };

/** What the partner's phone receives for a signal: the message plus who sent it. */
export type WalkieSignalPayload = WalkieSignalMessage & { fromUserId: string };

export interface WalkiePresencePayload {
  userId: string;
  present: boolean;
}

export interface WalkieRelayResult {
  delivered: boolean;
}

function assertValidSignal(signal: WalkieSignalMessage): void {
  const fail = (path: string, message: string): never => {
    throw new ValidationError('Request validation failed', [{ path, message }]);
  };
  if (!signal || typeof signal !== 'object') {
    fail('signal', 'Signal must be an object');
  }
  if (signal.type === 'offer' || signal.type === 'answer') {
    if (
      typeof signal.sdp !== 'string' ||
      signal.sdp.length === 0 ||
      signal.sdp.length > SDP_MAX_LENGTH
    ) {
      fail('signal.sdp', `Session description must be 1-${SDP_MAX_LENGTH} characters`);
    }
    return;
  }
  if (signal.type === 'candidate') {
    if (signal.candidate === null) {
      return;
    }
    if (
      !signal.candidate ||
      typeof signal.candidate.candidate !== 'string' ||
      signal.candidate.candidate.length === 0 ||
      signal.candidate.candidate.length > ICE_CANDIDATE_MAX_LENGTH
    ) {
      fail('signal.candidate', `ICE candidate must be 1-${ICE_CANDIDATE_MAX_LENGTH} characters`);
    }
    return;
  }
  fail('signal.type', 'Signal type must be offer, answer, or candidate');
}

interface WalkieDeps {
  couples: CoupleRepository;
  publisher: RealtimePublisher;
}

async function linkedPartnerId(
  couples: CoupleRepository,
  userId: string,
): Promise<{ home: HomeRecord; partnerId: string }> {
  const home = await couples.findActiveForUser(userId);
  if (!home) {
    throw new NotFoundError('Home not found');
  }
  const partnerId = partnerIdOf(home, userId);
  if (!partnerId || home.status !== 'linked') {
    throw new ConflictError('Link with your partner before using the walkie-talkie');
  }
  return { home, partnerId };
}

/**
 * Stateless walkie signaling. Phones announce themselves when the walkie
 * screen opens/closes and relay WebRTC offer/answer/ICE messages; the
 * server only derives the partner from the linked home and forwards —
 * no call state is stored.
 */
export class SetWalkiePresence {
  constructor(private readonly dependencies: WalkieDeps) {}

  async execute(input: {
    userId: string;
    present: boolean;
  }): Promise<WalkieRelayResult> {
    const { partnerId } = await linkedPartnerId(
      this.dependencies.couples,
      input.userId,
    );
    this.dependencies.publisher.toUser(partnerId, WALKIE_PRESENCE_EVENT, {
      userId: input.userId,
      present: input.present,
    } satisfies WalkiePresencePayload);
    return { delivered: true };
  }
}

export class RelayWalkieSignal {
  constructor(private readonly dependencies: WalkieDeps) {}

  async execute(input: {
    userId: string;
    signal: WalkieSignalMessage;
  }): Promise<WalkieRelayResult> {
    assertValidSignal(input.signal);
    const { partnerId } = await linkedPartnerId(
      this.dependencies.couples,
      input.userId,
    );
    this.dependencies.publisher.toUser(partnerId, WALKIE_SIGNAL_EVENT, {
      ...input.signal,
      fromUserId: input.userId,
    } satisfies WalkieSignalPayload);
    return { delivered: true };
  }
}
