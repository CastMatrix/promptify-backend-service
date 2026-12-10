import type { Request, Response } from 'express';
import { AuthenticationError } from '@/shared/errors/app-error';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import type { CreateUpload } from '@/modules/vinyl/application/use-cases/create-upload';
import type {
  CreateRecord,
  DeleteRecord,
  GetRecord,
  ListRecords,
  UpdateRecord,
} from '@/modules/vinyl/application/use-cases/records';
import type { AddTrack, RemoveTrack } from '@/modules/vinyl/application/use-cases/tracks';
import type { CompleteRecord, SendRecord } from '@/modules/vinyl/application/use-cases/delivery';
import type { GetPlaybackState } from '@/modules/vinyl/application/use-cases/playback';
import type {
  AddTrackBody,
  CreateRecordBody,
  ListRecordsQuery,
  RecordParams,
  TrackParams,
  UpdateRecordBody,
  UploadBody,
} from '@/modules/vinyl/presentation/validators/vinyl.validators';

export class VinylController {
  constructor(
    private readonly dependencies: {
      createUpload: CreateUpload;
      createRecord: CreateRecord;
      updateRecord: UpdateRecord;
      deleteRecord: DeleteRecord;
      listRecords: ListRecords;
      getRecord: GetRecord;
      addTrack: AddTrack;
      removeTrack: RemoveTrack;
      sendRecord: SendRecord;
      completeRecord: CompleteRecord;
      getPlaybackState: GetPlaybackState;
    },
  ) {}

  createUpload = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as UploadBody;
    const upload = await this.dependencies.createUpload.execute({ userId: auth.userId, ...body });
    sendSuccess(res, { status: 201, message: 'Upload URL created successfully', data: upload });
  };

  createRecord = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as CreateRecordBody;
    const record = await this.dependencies.createRecord.execute({ userId: auth.userId, ...body });
    sendSuccess(res, { status: 201, message: 'Record created successfully', data: record });
  };

  listRecords = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const query = req.validated?.query as ListRecordsQuery;
    const page = await this.dependencies.listRecords.execute({ userId: auth.userId, ...query });
    sendSuccess(res, {
      message: 'Records fetched successfully',
      data: page.items,
      pagination: page.pagination,
    });
  };

  getRecord = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as RecordParams;
    const record = await this.dependencies.getRecord.execute({
      userId: auth.userId,
      recordId: params.recordId,
    });
    sendSuccess(res, { message: 'Record fetched successfully', data: record });
  };

  updateRecord = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as RecordParams;
    const body = req.validated?.body as UpdateRecordBody;
    const record = await this.dependencies.updateRecord.execute({
      userId: auth.userId,
      recordId: params.recordId,
      patch: body,
    });
    sendSuccess(res, { message: 'Record updated successfully', data: record });
  };

  deleteRecord = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as RecordParams;
    await this.dependencies.deleteRecord.execute({
      userId: auth.userId,
      recordId: params.recordId,
    });
    sendSuccess(res, { message: 'Record deleted successfully', data: null });
  };

  addTrack = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as RecordParams;
    const body = req.validated?.body as AddTrackBody;
    const record = await this.dependencies.addTrack.execute({
      userId: auth.userId,
      recordId: params.recordId,
      ...body,
    });
    sendSuccess(res, { status: 201, message: 'Track added successfully', data: record });
  };

  removeTrack = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as TrackParams;
    const record = await this.dependencies.removeTrack.execute({
      userId: auth.userId,
      recordId: params.recordId,
      trackId: params.trackId,
    });
    sendSuccess(res, { message: 'Track removed successfully', data: record });
  };

  sendRecord = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as RecordParams;
    const record = await this.dependencies.sendRecord.execute({
      userId: auth.userId,
      recordId: params.recordId,
    });
    sendSuccess(res, { message: 'Record sent successfully', data: record });
  };

  completeRecord = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as RecordParams;
    const record = await this.dependencies.completeRecord.execute({
      userId: auth.userId,
      recordId: params.recordId,
    });
    sendSuccess(res, { message: 'Record completed successfully', data: record });
  };

  session = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const snapshot = await this.dependencies.getPlaybackState.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Playback state fetched successfully', data: snapshot });
  };

  private requireAuth(req: Request): NonNullable<Request['auth']> {
    if (!req.auth) {
      throw new AuthenticationError('Authentication required');
    }
    return req.auth;
  }
}
