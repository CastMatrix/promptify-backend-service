import type { Request, Response } from 'express';
import { AuthenticationError, NotFoundError } from '@/shared/errors/app-error';
import { sendSuccess } from '@/shared/presentation/http/api-response';
import type { AnswerDailyQuestion } from '@/modules/couples/application/use-cases/daily-question';
import type { GetDailyQuestion } from '@/modules/couples/application/use-cases/daily-question';
import type {
  CreateHome,
  GetCurrentHome,
  JoinHome,
  TouchPresence,
  UnlinkHome,
  UpdateDistance,
  UpdateMood,
} from '@/modules/couples/application/use-cases/home-lifecycle';
import type {
  CreateMemory,
  CreateSnapUpload,
  ListMemories,
  ReactToMemory,
} from '@/modules/couples/application/use-cases/memories';
import type {
  CreateMilestone,
  ListMilestones,
  UpsertMeetup,
} from '@/modules/couples/application/use-cases/meetup-milestones';
import type {
  GetDistanceView,
  StopSharing,
  UpdateLocation,
} from '@/modules/couples/application/use-cases/location';
import type { GetPartnerWeather } from '@/modules/couples/application/use-cases/weather';
import type {
  GetBatteryView,
  UpdateBattery,
} from '@/modules/couples/application/use-cases/battery';
import type {
  AcceptDecision,
  AddDecisionIdea,
  AskDecision,
  DeleteDecisionIdea,
  GetDecisionView,
  ResetDecision,
  SpinDecision,
} from '@/modules/couples/application/use-cases/decision';
import type {
  AnswerBody,
  BatteryBody,
  CreateMemoryBody,
  DecisionAskBody,
  DecisionIdeaParams,
  DecisionTitleBody,
  DistanceBody,
  JoinHomeBody,
  ListMemoriesQuery,
  LocationBody,
  MeetupBody,
  MemoryParams,
  MilestoneBody,
  MoodBody,
  ReactionBody,
  SnapUploadBody,
} from '@/modules/couples/presentation/validators/couple.validators';

export class CoupleController {
  constructor(
    private readonly dependencies: {
      createHome: CreateHome;
      joinHome: JoinHome;
      getCurrentHome: GetCurrentHome;
      unlinkHome: UnlinkHome;
      touchPresence: TouchPresence;
      updateDistance: UpdateDistance;
      updateMood: UpdateMood;
      listMemories: ListMemories;
      createMemory: CreateMemory;
      createSnapUpload: CreateSnapUpload;
      reactToMemory: ReactToMemory;
      getDailyQuestion: GetDailyQuestion;
      answerDailyQuestion: AnswerDailyQuestion;
      upsertMeetup: UpsertMeetup;
      listMilestones: ListMilestones;
      createMilestone: CreateMilestone;
      getLocationView?: GetDistanceView;
      reportLocation?: UpdateLocation;
      stopLocationSharing?: StopSharing;
      getPartnerWeather?: GetPartnerWeather;
      getBatteryView?: GetBatteryView;
      reportBattery?: UpdateBattery;
      getDecisionView?: GetDecisionView;
      addDecisionIdea?: AddDecisionIdea;
      deleteDecisionIdea?: DeleteDecisionIdea;
      askDecision?: AskDecision;
      acceptDecision?: AcceptDecision;
      spinDecision?: SpinDecision;
      resetDecision?: ResetDecision;
    },
  ) {}

  create = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const home = await this.dependencies.createHome.execute({ userId: auth.userId });
    sendSuccess(res, { status: 201, message: 'Home created successfully', data: home });
  };

  join = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as JoinHomeBody;
    const home = await this.dependencies.joinHome.execute({ userId: auth.userId, code: body.code });
    sendSuccess(res, { message: 'Home linked successfully', data: home });
  };

  current = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const home = await this.dependencies.getCurrentHome.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Home fetched successfully', data: home });
  };

  unlink = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    await this.dependencies.unlinkHome.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Home unlinked successfully', data: null });
  };

  presence = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const presence = await this.dependencies.touchPresence.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Presence updated successfully', data: presence });
  };

  distance = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as DistanceBody;
    const distance = await this.dependencies.updateDistance.execute({
      userId: auth.userId,
      together: body.together,
      ...(body.kilometers === undefined ? {} : { kilometers: body.kilometers }),
    });
    sendSuccess(res, { message: 'Distance updated successfully', data: distance });
  };

  mood = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as MoodBody;
    const home = await this.dependencies.updateMood.execute({
      userId: auth.userId,
      emoji: body.emoji,
      label: body.label,
      ...(body.note === undefined ? {} : { note: body.note }),
    });
    sendSuccess(res, { message: 'Mood updated successfully', data: home });
  };

  listMemories = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const query = req.validated?.query as ListMemoriesQuery;
    const page = await this.dependencies.listMemories.execute({
      userId: auth.userId,
      page: query.page,
      limit: query.limit,
      ...(query.kind ? { kind: query.kind } : {}),
    });
    sendSuccess(res, {
      message: 'Memories fetched successfully',
      data: page.items,
      pagination: page.pagination,
    });
  };

  createMemory = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as CreateMemoryBody;
    const memory = await this.dependencies.createMemory.execute(
      body.kind === 'doodle'
        ? {
            userId: auth.userId,
            kind: 'doodle',
            strokes: body.strokes,
            ...(body.note === undefined ? {} : { note: body.note }),
          }
        : {
            userId: auth.userId,
            kind: 'snap',
            mediaKey: body.mediaKey,
            ...(body.note === undefined ? {} : { note: body.note }),
            ...(body.voiceMediaKey === undefined
              ? {}
              : { voiceMediaKey: body.voiceMediaKey }),
            ...(body.voiceDurationMs === undefined
              ? {}
              : { voiceDurationMs: body.voiceDurationMs }),
            ...(body.voiceWaveform === undefined
              ? {}
              : { voiceWaveform: body.voiceWaveform }),
          },
    );
    sendSuccess(res, { status: 201, message: 'Memory created successfully', data: memory });
  };

  createSnapUpload = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as SnapUploadBody;
    const upload = await this.dependencies.createSnapUpload.execute({
      userId: auth.userId,
      contentType: body.contentType,
      sizeBytes: body.sizeBytes,
      ...(body.purpose === undefined ? {} : { purpose: body.purpose }),
    });
    sendSuccess(res, { status: 201, message: 'Upload URL created successfully', data: upload });
  };

  react = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MemoryParams;
    const body = req.validated?.body as ReactionBody;
    const memory = await this.dependencies.reactToMemory.execute({
      userId: auth.userId,
      memoryId: params.memoryId,
      emoji: body.emoji,
    });
    sendSuccess(res, { message: 'Reaction saved successfully', data: memory });
  };

  question = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const question = await this.dependencies.getDailyQuestion.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Daily question fetched successfully', data: question });
  };

  answer = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as AnswerBody;
    const question = await this.dependencies.answerDailyQuestion.execute({
      userId: auth.userId,
      answer: body.answer,
    });
    sendSuccess(res, { status: 201, message: 'Answer submitted successfully', data: question });
  };

  meetup = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as MeetupBody;
    const meetup = await this.dependencies.upsertMeetup.execute({
      userId: auth.userId,
      title: body.title,
      meetupAt: new Date(body.meetupAt),
    });
    sendSuccess(res, { message: 'Meetup saved successfully', data: meetup });
  };

  listMilestones = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const milestones = await this.dependencies.listMilestones.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Milestones fetched successfully', data: milestones });
  };

  createMilestone = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as MilestoneBody;
    const milestone = await this.dependencies.createMilestone.execute({
      userId: auth.userId,
      label: body.label,
    });
    sendSuccess(res, { status: 201, message: 'Milestone created successfully', data: milestone });
  };

  locationView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireLocation().getLocationView.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Location view fetched successfully', data: view });
  };

  reportLocation = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as LocationBody;
    const { reportLocation } = this.requireLocation();
    const result = await reportLocation.execute({
      userId: auth.userId,
      latitude: body.latitude,
      longitude: body.longitude,
      accuracyMeters: body.accuracy ?? null,
    });
    sendSuccess(res, { message: 'Location updated successfully', data: result });
  };

  stopLocationSharing = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireLocation().stopLocationSharing.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Location sharing stopped successfully', data: view });
  };

  partnerWeather = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const getPartnerWeather = this.dependencies.getPartnerWeather;
    if (!getPartnerWeather) {
      throw new NotFoundError('Partner weather is not available');
    }
    const weather = await getPartnerWeather.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Partner weather fetched successfully', data: weather });
  };

  myWeather = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const getPartnerWeather = this.dependencies.getPartnerWeather;
    if (!getPartnerWeather) {
      throw new NotFoundError('Own weather is not available');
    }
    const weather = await getPartnerWeather.execute({ userId: auth.userId, subject: 'mine' });
    sendSuccess(res, { message: 'Own weather fetched successfully', data: weather });
  };

  batteryView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireBattery().getBatteryView.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Battery view fetched successfully', data: view });
  };

  reportBattery = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as BatteryBody;
    const share = await this.requireBattery().reportBattery.execute({
      userId: auth.userId,
      level: body.level,
      isCharging: body.isCharging,
    });
    sendSuccess(res, { message: 'Battery updated successfully', data: share });
  };

  decideView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireDecide().getDecisionView.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Decision view fetched successfully', data: view });
  };

  addDecideIdea = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as DecisionTitleBody;
    const view = await this.requireDecide().addDecisionIdea.execute({
      userId: auth.userId,
      title: body.title,
    });
    sendSuccess(res, { status: 201, message: 'Idea added successfully', data: view });
  };

  deleteDecideIdea = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as DecisionIdeaParams;
    const view = await this.requireDecide().deleteDecisionIdea.execute({
      userId: auth.userId,
      ideaId: params.ideaId,
    });
    sendSuccess(res, { message: 'Idea deleted successfully', data: view });
  };

  askDecide = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as DecisionAskBody;
    const view = await this.requireDecide().askDecision.execute({
      userId: auth.userId,
      kind: body.kind,
    });
    sendSuccess(res, { message: 'Decision ask saved successfully', data: view });
  };

  acceptDecide = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireDecide().acceptDecision.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Decision ask accepted successfully', data: view });
  };

  spinDecide = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireDecide().spinDecision.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Winner decided successfully', data: view });
  };

  resetDecide = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireDecide().resetDecision.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Decision reset successfully', data: view });
  };

  private requireDecide(): {
    getDecisionView: GetDecisionView;
    addDecisionIdea: AddDecisionIdea;
    deleteDecisionIdea: DeleteDecisionIdea;
    askDecision: AskDecision;
    acceptDecision: AcceptDecision;
    spinDecision: SpinDecision;
    resetDecision: ResetDecision;
  } {
    const {
      getDecisionView,
      addDecisionIdea,
      deleteDecisionIdea,
      askDecision,
      acceptDecision,
      spinDecision,
      resetDecision,
    } = this.dependencies;
    if (
      !getDecisionView ||
      !addDecisionIdea ||
      !deleteDecisionIdea ||
      !askDecision ||
      !acceptDecision ||
      !spinDecision ||
      !resetDecision
    ) {
      throw new NotFoundError('Decision roulette is not available');
    }
    return {
      getDecisionView,
      addDecisionIdea,
      deleteDecisionIdea,
      askDecision,
      acceptDecision,
      spinDecision,
      resetDecision,
    };
  }

  private requireBattery(): {
    getBatteryView: GetBatteryView;
    reportBattery: UpdateBattery;
  } {
    const { getBatteryView, reportBattery } = this.dependencies;
    if (!getBatteryView || !reportBattery) {
      throw new NotFoundError('Battery together is not available');
    }
    return { getBatteryView, reportBattery };
  }

  private requireLocation(): {
    getLocationView: GetDistanceView;
    reportLocation: UpdateLocation;
    stopLocationSharing: StopSharing;
  } {
    const { getLocationView, reportLocation, stopLocationSharing } = this.dependencies;
    if (!getLocationView || !reportLocation || !stopLocationSharing) {
      throw new NotFoundError('Location sharing is not available');
    }
    return { getLocationView, reportLocation, stopLocationSharing };
  }

  private requireAuth(req: Request): NonNullable<Request['auth']> {
    if (!req.auth) {
      throw new AuthenticationError('Authentication required');
    }
    return req.auth;
  }
}
