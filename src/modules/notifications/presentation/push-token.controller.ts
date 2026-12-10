import type { Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticationError } from '@/shared/errors/app-error';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import type {
  RegisterPushToken,
  UnregisterPushToken,
} from '@/modules/notifications/application/use-cases/push-tokens';

export const registerPushTokenBodySchema = z
  .object({
    token: z.string().trim().min(20).max(512),
    platform: z.enum(['android', 'ios']),
  })
  .strict();

export const unregisterPushTokenBodySchema = z
  .object({ token: z.string().trim().min(20).max(512) })
  .strict();

type RegisterBody = z.infer<typeof registerPushTokenBodySchema>;
type UnregisterBody = z.infer<typeof unregisterPushTokenBodySchema>;

export class PushTokenController {
  constructor(
    private readonly dependencies: {
      registerPushToken: RegisterPushToken;
      unregisterPushToken: UnregisterPushToken;
    },
  ) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as RegisterBody;
    await this.dependencies.registerPushToken.execute({ userId: auth.userId, ...body });
    sendSuccess(res, { message: 'Push token registered successfully', data: null });
  };

  unregister = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as UnregisterBody;
    await this.dependencies.unregisterPushToken.execute({ userId: auth.userId, token: body.token });
    sendSuccess(res, { message: 'Push token removed successfully', data: null });
  };

  private requireAuth(req: Request): NonNullable<Request['auth']> {
    if (!req.auth) {
      throw new AuthenticationError('Authentication required');
    }
    return req.auth;
  }
}
