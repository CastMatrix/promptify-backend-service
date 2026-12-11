/** The caller's couple home, resolved by the couples module. */
export interface HomeMembership {
  homeId: string;
  linked: boolean;
  partnerId: string | null;
}

export interface HomeDirectory {
  membershipFor(userId: string): Promise<HomeMembership | null>;
  displayName(userId: string): Promise<string | null>;
  /** The user's language preference, for rendering pushes in their language. */
  locale(userId: string): Promise<string | null>;
}

/** Pushes realtime events to sockets. A no-op until the Socket.IO server is attached. */
export interface RealtimePublisher {
  toHome(homeId: string, event: string, payload: unknown, exceptSocketId?: string): void;
  toUser(userId: string, event: string, payload: unknown): void;
}

export interface PresenceReader {
  isOnline(userId: string): Promise<boolean>;
}

export interface PartnerNotification {
  title: string;
  body: string;
  data: Record<string, string>;
}

/** Background delivery (FCM). The app may be closed, so this only invites the partner back in. */
export interface PartnerNotifier {
  notify(userId: string, notification: PartnerNotification): Promise<void>;
}

/** Returns true the first time a key is seen inside the window. */
export interface Throttle {
  acquire(key: string, ttlSeconds: number): Promise<boolean>;
}
