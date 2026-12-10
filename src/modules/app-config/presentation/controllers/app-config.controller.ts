import type { Request, Response } from 'express';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import type { GetAppConfig } from '@/modules/app-config/application/use-cases/get-app-config';

export class AppConfigController {
  constructor(private readonly dependencies: { getAppConfig: GetAppConfig }) {}

  show = (_req: Request, res: Response): void => {
    res.setHeader('Cache-Control', 'no-store');
    sendSuccess(res, {
      message: 'App configuration',
      data: this.dependencies.getAppConfig.execute(),
    });
  };
}
