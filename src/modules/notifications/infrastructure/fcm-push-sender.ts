import { JWT } from 'google-auth-library';
import type { Logger } from 'pino';
import type {
  PushMessage,
  PushSendResult,
  PushSender,
} from '@/modules/notifications/application/push-sender';

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const REQUEST_TIMEOUT_MS = 10_000;

export interface FcmCredentials {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

interface FcmErrorBody {
  error?: { status?: string; details?: Array<{ errorCode?: string }> };
}

function isUnregistered(status: number, body: FcmErrorBody): boolean {
  if (status === 404) {
    return true;
  }
  const codes = body.error?.details?.map((detail) => detail.errorCode) ?? [];
  return codes.includes('UNREGISTERED');
}

/** Sends through the FCM HTTP v1 API with a service account. */
export class FcmPushSender implements PushSender {
  readonly enabled = true;
  private readonly auth: JWT;

  constructor(
    private readonly credentials: FcmCredentials,
    private readonly logger: Logger,
  ) {
    this.auth = new JWT({
      email: credentials.clientEmail,
      key: credentials.privateKey,
      scopes: [FCM_SCOPE],
    });
  }

  async send(tokens: readonly string[], message: PushMessage): Promise<PushSendResult> {
    const { token: accessToken } = await this.auth.getAccessToken();
    if (!accessToken) {
      throw new Error('FCM access token unavailable');
    }
    const url = `https://fcm.googleapis.com/v1/projects/${this.credentials.projectId}/messages:send`;
    const results = await Promise.all(
      tokens.map(async (token) => {
        const response = await fetch(url, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: message.title, body: message.body },
              data: message.data,
              android: { priority: 'HIGH' },
              apns: { payload: { aps: { sound: 'default' } } },
            },
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (response.ok) {
          return null;
        }
        const body = (await response.json().catch(() => ({}))) as FcmErrorBody;
        if (isUnregistered(response.status, body)) {
          return token;
        }
        this.logger.warn(
          { status: response.status, fcmStatus: body.error?.status },
          'fcm delivery failed',
        );
        return null;
      }),
    );
    return { invalidTokens: results.filter((token): token is string => token !== null) };
  }
}

/** Used when FCM is not configured. Realtime sockets and resync still work without it. */
export class LoggingPushSender implements PushSender {
  readonly enabled = false;

  constructor(private readonly logger: Logger) {}

  async send(tokens: readonly string[], message: PushMessage): Promise<PushSendResult> {
    this.logger.debug(
      { devices: tokens.length, title: message.title },
      'push skipped: FCM is not configured',
    );
    return { invalidTokens: [] };
  }
}
