import { Router } from 'express';
import type { RequestHandler } from 'express';
import { asyncHandler } from '@/shared/presentation/middleware/async-handler';
import { validate } from '@/shared/presentation/middleware/validate';
import type { VinylController } from '@/modules/vinyl/presentation/controllers/vinyl.controller';
import {
  addTrackBodySchema,
  createRecordBodySchema,
  listRecordsQuerySchema,
  recordParamsSchema,
  trackParamsSchema,
  updateRecordBodySchema,
  uploadBodySchema,
} from '@/modules/vinyl/presentation/validators/vinyl.validators';

export function createVinylRouter(input: {
  controller: VinylController;
  authenticate: RequestHandler;
  uploadLimiter: RequestHandler;
}): Router {
  const router = Router();
  const { controller } = input;
  router.use(input.authenticate);
  router.post(
    '/uploads',
    input.uploadLimiter,
    validate({ body: uploadBodySchema }),
    asyncHandler(controller.createUpload),
  );
  router.get(
    '/records',
    validate({ query: listRecordsQuerySchema }),
    asyncHandler(controller.listRecords),
  );
  router.post(
    '/records',
    validate({ body: createRecordBodySchema }),
    asyncHandler(controller.createRecord),
  );
  router.get(
    '/records/:recordId',
    validate({ params: recordParamsSchema }),
    asyncHandler(controller.getRecord),
  );
  router.patch(
    '/records/:recordId',
    validate({ params: recordParamsSchema, body: updateRecordBodySchema }),
    asyncHandler(controller.updateRecord),
  );
  router.delete(
    '/records/:recordId',
    validate({ params: recordParamsSchema }),
    asyncHandler(controller.deleteRecord),
  );
  router.post(
    '/records/:recordId/tracks',
    validate({ params: recordParamsSchema, body: addTrackBodySchema }),
    asyncHandler(controller.addTrack),
  );
  router.delete(
    '/records/:recordId/tracks/:trackId',
    validate({ params: trackParamsSchema }),
    asyncHandler(controller.removeTrack),
  );
  router.post(
    '/records/:recordId/send',
    validate({ params: recordParamsSchema }),
    asyncHandler(controller.sendRecord),
  );
  router.post(
    '/records/:recordId/complete',
    validate({ params: recordParamsSchema }),
    asyncHandler(controller.completeRecord),
  );
  router.get('/session', asyncHandler(controller.session));
  return router;
}
