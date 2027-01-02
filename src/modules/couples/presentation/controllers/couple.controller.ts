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
  FreshDecideRound,
  GetDecideHistory,
  GetDecisionView,
  ResetDecision,
  SpinDecision,
} from '@/modules/couples/application/use-cases/decision';
import type {
  GetWatchParty,
  ResetWatchParty,
  SetWatchReady,
  SetWatchShow,
  StartWatchCountdown,
} from '@/modules/couples/application/use-cases/watch-party';
import type {
  AnswerTrivia,
  CreateTriviaQuestion,
  GetTrivia,
  NextTrivia,
  ResetTrivia,
  StartTriviaRound,
} from '@/modules/couples/application/use-cases/trivia';
import type {
  GetTelepathy,
  NextTelepathy,
  ResetTelepathy,
  StartTelepathy,
  SubmitTelepathyEntry,
} from '@/modules/couples/application/use-cases/telepathy';
import type {
  CreatePartnerScratch,
  DealDailyScratch,
  DealOccasionScratch,
  DealScratch,
  FreshScratch,
  GetScratch,
  GetScratchHistory,
  ReportScratchProgress,
  ResetScratch,
  RevealScratch,
  SetScratchBirthday,
  SetScratchFoil,
} from '@/modules/couples/application/use-cases/scratch';
import type {
  GetSplitSnap,
  GetSplitSnapTimeline,
  ResetSplitSnap,
  SetSplitSnapVault,
  StartSplitSnap,
  SubmitSplitSnap,
} from '@/modules/couples/application/use-cases/split-snap';
import type {
  AddCoDrawStroke,
  ClearCoDraw,
  GetCoDraw,
  UndoCoDrawStroke,
} from '@/modules/couples/application/use-cases/codraw';
import type {
  CreateCapsule,
  DeleteCapsule,
  GetCapsules,
  OpenCapsule,
} from '@/modules/couples/application/use-cases/capsule';
import type {
  ChangeWishStatus,
  CommentOnWish,
  CompleteWish,
  ConfirmWishMatch,
  CreateWish,
  DeleteWish,
  DeleteWishComment,
  EndWishSurprise,
  GetWish,
  GetWishlist,
  PickRandomWish,
  PlanWishDate,
  PlanWishSurprise,
  ReactToWish,
  RemoveWishReaction,
  UpdateWish,
} from '@/modules/couples/application/use-cases/wishlist';
import type {
  AddMapMemoryMedia,
  CreateMapJourney,
  CreateMapMemory,
  DeleteMapJourney,
  DeleteMapMemory,
  GetMapMemory,
  GetMemoryMap,
  GetMemoryTimeline,
  ReliveMemoryDay,
  ReverseMapPlace,
  SearchMapPlaces,
  UpdateMapJourney,
  UpdateMapMemory,
  UpdateMapMemoryPrefs,
} from '@/modules/couples/application/use-cases/memory-map';
import type {
  CreateCustomOccasion,
  CreateMoment,
  DeleteCustomOccasion,
  DeleteMoment,
  GetMoments,
  RespondToMoment,
} from '@/modules/couples/application/use-cases/moment';
import type {
  AnswerBody,
  BatteryBody,
  CreateMemoryBody,
  CapsuleCreateBody,
  CapsuleParams,
  WishCommentBody,
  WishCommentParams,
  WishCompleteBody,
  WishCreateBody,
  WishMatchParams,
  WishParams,
  WishPlanBody,
  WishRandomQuery,
  WishReactionBody,
  WishStatusBody,
  WishSurpriseBody,
  WishUpdateBody,
  MapJourneyParams,
  MapJourneyUpdateBody,
  MapJourneyWriteBody,
  MapMemoryCreateBody,
  MapMemoryMediaBody,
  MapMemoryParams,
  MapMemoryQuery,
  MapMemoryUpdateBody,
  MapPlaceReverseQuery,
  MapPlaceSearchQuery,
  MapPrefsBody,
  MapReliveQuery,
  MapTimelineQuery,
  CustomOccasionBody,
  CustomOccasionParams,
  DecisionAskBody,
  MomentCreateBody,
  MomentParams,
  MomentResponseBody,
  DecisionHistoryQuery,
  DecisionIdeaParams,
  DecisionTitleBody,
  TriviaAnswerBody,
  TriviaQuestionBody,
  TriviaStartBody,
  TelepathyStartBody,
  TelepathySubmitBody,
  ScratchBirthdayBody,
  ScratchCustomBody,
  ScratchFoilBody,
  ScratchOccasionBody,
  ScratchPercentBody,
  SplitSnapMemoryParams,
  SplitSnapStartBody,
  SplitSnapSubmitBody,
  SplitSnapVaultBody,
  CodrawStrokeBody,
  WatchReadyBody,
  WatchShowBody,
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
      freshDecideRound?: FreshDecideRound;
      getDecideHistory?: GetDecideHistory;
      getWatchParty?: GetWatchParty;
      setWatchShow?: SetWatchShow;
      setWatchReady?: SetWatchReady;
      startWatchCountdown?: StartWatchCountdown;
      resetWatchParty?: ResetWatchParty;
      getTrivia?: GetTrivia;
      startTriviaRound?: StartTriviaRound;
      answerTrivia?: AnswerTrivia;
      nextTrivia?: NextTrivia;
      resetTrivia?: ResetTrivia;
      createTriviaQuestion?: CreateTriviaQuestion;
      getTelepathy?: GetTelepathy;
      startTelepathy?: StartTelepathy;
      submitTelepathy?: SubmitTelepathyEntry;
      nextTelepathy?: NextTelepathy;
      resetTelepathy?: ResetTelepathy;
      getScratch?: GetScratch;
      dealScratch?: DealScratch;
      reportScratchProgress?: ReportScratchProgress;
      revealScratch?: RevealScratch;
      setScratchFoil?: SetScratchFoil;
      resetScratch?: ResetScratch;
      freshScratch?: FreshScratch;
      setScratchBirthday?: SetScratchBirthday;
      createPartnerScratch?: CreatePartnerScratch;
      dealDailyScratch?: DealDailyScratch;
      dealOccasionScratch?: DealOccasionScratch;
      getScratchHistory?: GetScratchHistory;
      getSplitSnap?: GetSplitSnap;
      startSplitSnap?: StartSplitSnap;
      submitSplitSnap?: SubmitSplitSnap;
      resetSplitSnap?: ResetSplitSnap;
      getSplitSnapTimeline?: GetSplitSnapTimeline;
      setSplitSnapVault?: SetSplitSnapVault;
      getCoDraw?: GetCoDraw;
      addCoDrawStroke?: AddCoDrawStroke;
      undoCoDrawStroke?: UndoCoDrawStroke;
      clearCoDraw?: ClearCoDraw;
      getCapsules?: GetCapsules;
      createCapsule?: CreateCapsule;
      openCapsule?: OpenCapsule;
      deleteCapsule?: DeleteCapsule;
      getMoments?: GetMoments;
      createMoment?: CreateMoment;
      deleteMoment?: DeleteMoment;
      respondToMoment?: RespondToMoment;
      createCustomOccasion?: CreateCustomOccasion;
      deleteCustomOccasion?: DeleteCustomOccasion;
      getWishlist?: GetWishlist;
      getWish?: GetWish;
      createWish?: CreateWish;
      updateWish?: UpdateWish;
      deleteWish?: DeleteWish;
      changeWishStatus?: ChangeWishStatus;
      reactToWish?: ReactToWish;
      removeWishReaction?: RemoveWishReaction;
      commentOnWish?: CommentOnWish;
      deleteWishComment?: DeleteWishComment;
      confirmWishMatch?: ConfirmWishMatch;
      planWishSurprise?: PlanWishSurprise;
      endWishSurprise?: EndWishSurprise;
      pickRandomWish?: PickRandomWish;
      completeWish?: CompleteWish;
      planWishDate?: PlanWishDate;
      getMemoryMap?: GetMemoryMap;
      getMapMemory?: GetMapMemory;
      createMapMemory?: CreateMapMemory;
      updateMapMemory?: UpdateMapMemory;
      deleteMapMemory?: DeleteMapMemory;
      addMapMemoryMedia?: AddMapMemoryMedia;
      getMemoryTimeline?: GetMemoryTimeline;
      reliveMemoryDay?: ReliveMemoryDay;
      searchMapPlaces?: SearchMapPlaces;
      reverseMapPlace?: ReverseMapPlace;
      createMapJourney?: CreateMapJourney;
      updateMapJourney?: UpdateMapJourney;
      deleteMapJourney?: DeleteMapJourney;
      updateMapMemoryPrefs?: UpdateMapMemoryPrefs;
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
            ...(body.voiceMediaKey === undefined ? {} : { voiceMediaKey: body.voiceMediaKey }),
            ...(body.voiceDurationMs === undefined
              ? {}
              : { voiceDurationMs: body.voiceDurationMs }),
            ...(body.voiceWaveform === undefined ? {} : { voiceWaveform: body.voiceWaveform }),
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

  freshDecide = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireDecide().freshDecideRound.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Decision round cleared successfully', data: view });
  };

  decideHistory = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const query = (req.validated?.query as DecisionHistoryQuery | undefined) ?? {};
    const history = await this.requireDecide().getDecideHistory.execute({
      userId: auth.userId,
      limit: query.limit,
      cursor: query.cursor,
    });
    sendSuccess(res, {
      message: 'Decision spin history fetched successfully',
      data: history,
    });
  };

  watchPartyView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireWatchParty().getWatchParty.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Watch party fetched successfully', data: view });
  };

  setWatchShow = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as WatchShowBody;
    const view = await this.requireWatchParty().setWatchShow.execute({
      userId: auth.userId,
      platform: body.platform,
      title: body.title,
    });
    sendSuccess(res, { message: 'Watch show saved successfully', data: view });
  };

  setWatchReady = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as WatchReadyBody;
    const view = await this.requireWatchParty().setWatchReady.execute({
      userId: auth.userId,
      ready: body.ready,
    });
    sendSuccess(res, { message: 'Ready state saved successfully', data: view });
  };

  startWatchCountdown = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireWatchParty().startWatchCountdown.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Watch countdown started successfully', data: view });
  };

  resetWatchParty = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireWatchParty().resetWatchParty.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Watch party reset successfully', data: view });
  };

  triviaView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireTrivia().getTrivia.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Trivia fetched successfully', data: view });
  };

  startTrivia = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = (req.validated?.body ?? {}) as TriviaStartBody;
    const view = await this.requireTrivia().startTriviaRound.execute({
      userId: auth.userId,
      mode: body.mode,
      category: body.category,
    });
    sendSuccess(res, { message: 'Trivia round started successfully', data: view });
  };

  createTriviaQuestion = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as TriviaQuestionBody;
    const view = await this.requireTrivia().createTriviaQuestion.execute({
      userId: auth.userId,
      prompt: body.prompt,
      options: body.options,
    });
    sendSuccess(res, { message: 'Trivia question saved successfully', data: view });
  };

  answerTrivia = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as TriviaAnswerBody;
    const view = await this.requireTrivia().answerTrivia.execute({
      userId: auth.userId,
      optionIndex: body.optionIndex,
    });
    sendSuccess(res, { message: 'Trivia answer saved successfully', data: view });
  };

  nextTrivia = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireTrivia().nextTrivia.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Trivia advanced successfully', data: view });
  };

  resetTrivia = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireTrivia().resetTrivia.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Trivia reset successfully', data: view });
  };

  telepathyView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireTelepathy().getTelepathy.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Telepathy fetched successfully', data: view });
  };

  startTelepathy = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = (req.validated?.body ?? {}) as TelepathyStartBody;
    const view = await this.requireTelepathy().startTelepathy.execute({
      userId: auth.userId,
      mode: body.mode,
      category: body.category,
    });
    sendSuccess(res, { message: 'Telepathy started successfully', data: view });
  };

  submitTelepathy = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as TelepathySubmitBody;
    const view = await this.requireTelepathy().submitTelepathy.execute({
      userId: auth.userId,
      choice: body.choice,
    });
    sendSuccess(res, { message: 'Telepathy answer saved successfully', data: view });
  };

  nextTelepathy = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireTelepathy().nextTelepathy.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Telepathy advanced successfully', data: view });
  };

  resetTelepathy = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireTelepathy().resetTelepathy.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Telepathy reset successfully', data: view });
  };

  scratchView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireScratch().getScratch.execute({
      userId: auth.userId,
      timezone: typeof req.query.timezone === 'string' ? req.query.timezone : undefined,
    });
    sendSuccess(res, { message: 'Scratch card fetched successfully', data: view });
  };

  dealScratch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireScratch().dealScratch.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Scratch surprise dealt successfully', data: view });
  };

  reportScratchProgress = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as ScratchPercentBody;
    const view = await this.requireScratch().reportScratchProgress.execute({
      userId: auth.userId,
      percent: body.percent,
      cells: body.cells,
    });
    sendSuccess(res, { message: 'Scratch progress saved successfully', data: view });
  };

  revealScratch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as ScratchPercentBody;
    const view = await this.requireScratch().revealScratch.execute({
      userId: auth.userId,
      percent: body.percent,
    });
    sendSuccess(res, { message: 'Scratch surprise revealed successfully', data: view });
  };

  setScratchFoil = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as ScratchFoilBody;
    const view = await this.requireScratch().setScratchFoil.execute({
      userId: auth.userId,
      foilTheme: body.foilTheme,
    });
    sendSuccess(res, { message: 'Scratch foil updated successfully', data: view });
  };

  resetScratch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireScratch().resetScratch.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Scratch card reset successfully', data: view });
  };

  freshScratch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireScratch().freshScratch.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Scratch card returned to the lobby', data: view });
  };

  setScratchBirthday = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as ScratchBirthdayBody;
    const view = await this.requireScratch().setScratchBirthday.execute({
      userId: auth.userId,
      monthDay: body.monthDay,
    });
    sendSuccess(res, { message: 'Scratch birthday saved successfully', data: view });
  };

  scratchHistory = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const history = await this.requireScratch().getScratchHistory.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Scratch history fetched successfully', data: history });
  };

  createPartnerScratch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as ScratchCustomBody;
    const view = await this.requireScratch().createPartnerScratch.execute({
      userId: auth.userId,
      message: body.message,
      category: body.category,
      foilTheme: body.foilTheme,
    });
    sendSuccess(res, { message: 'Scratch surprise created successfully', data: view });
  };

  dealDailyScratch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireScratch().dealDailyScratch.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Daily scratch surprise dealt successfully', data: view });
  };

  dealOccasionScratch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as ScratchOccasionBody;
    const view = await this.requireScratch().dealOccasionScratch.execute({
      userId: auth.userId,
      occasion: body.occasion,
    });
    sendSuccess(res, { message: 'Occasion scratch surprise dealt successfully', data: view });
  };

  splitSnapView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireSplitSnap().getSplitSnap.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Split-snap fetched successfully', data: view });
  };

  startSplitSnap = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = (req.validated?.body as SplitSnapStartBody | undefined) ?? {};
    const view = await this.requireSplitSnap().startSplitSnap.execute({
      userId: auth.userId,
      themeId: body.themeId,
      customTheme: body.customTheme,
    });
    sendSuccess(res, { message: 'Split-snap window opened successfully', data: view });
  };

  submitSplitSnap = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as SplitSnapSubmitBody;
    const view = await this.requireSplitSnap().submitSplitSnap.execute({
      userId: auth.userId,
      mediaKey: body.mediaKey,
      camera: body.camera,
    });
    sendSuccess(res, { message: 'Split-snap posted successfully', data: view });
  };

  resetSplitSnap = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireSplitSnap().resetSplitSnap.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Split-snap reset successfully', data: view });
  };

  splitSnapTimeline = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireSplitSnap().getSplitSnapTimeline.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Split-snap timeline fetched successfully', data: view });
  };

  splitSnapVault = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireSplitSnap().getSplitSnapTimeline.execute({
      userId: auth.userId,
      vaultOnly: true,
    });
    sendSuccess(res, { message: 'Split-snap vault fetched successfully', data: view });
  };

  setSplitSnapVault = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as SplitSnapMemoryParams;
    const body = req.validated?.body as SplitSnapVaultBody;
    const view = await this.requireSplitSnap().setSplitSnapVault.execute({
      userId: auth.userId,
      memoryId: params.memoryId,
      saved: body.saved,
    });
    sendSuccess(res, { message: 'Split-snap vault updated successfully', data: view });
  };

  coDrawView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireCoDraw().getCoDraw.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Co-draw fetched successfully', data: view });
  };

  addCoDrawStroke = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as CodrawStrokeBody;
    const view = await this.requireCoDraw().addCoDrawStroke.execute({
      userId: auth.userId,
      stroke: body.stroke,
    });
    sendSuccess(res, { message: 'Co-draw stroke added successfully', data: view });
  };

  undoCoDrawStroke = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireCoDraw().undoCoDrawStroke.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Co-draw stroke undone successfully', data: view });
  };

  clearCoDraw = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireCoDraw().clearCoDraw.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Co-draw canvas cleared successfully', data: view });
  };

  capsuleView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireCapsules().getCapsules.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Capsules fetched successfully', data: view });
  };

  createCapsule = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as CapsuleCreateBody;
    const view = await this.requireCapsules().createCapsule.execute({
      userId: auth.userId,
      title: body.title,
      body: body.body,
      mediaType: body.mediaType,
      mediaKey: body.mediaKey,
      unlockAt: body.unlockAt,
    });
    sendSuccess(res, { status: 201, message: 'Capsule sealed successfully', data: view });
  };

  openCapsule = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as CapsuleParams;
    const view = await this.requireCapsules().openCapsule.execute({
      userId: auth.userId,
      capsuleId: params.capsuleId,
    });
    sendSuccess(res, { message: 'Capsule opened successfully', data: view });
  };

  deleteCapsule = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as CapsuleParams;
    const view = await this.requireCapsules().deleteCapsule.execute({
      userId: auth.userId,
      capsuleId: params.capsuleId,
    });
    sendSuccess(res, { message: 'Capsule deleted successfully', data: view });
  };

  momentView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireMoments().getMoments.execute({
      userId: auth.userId,
    });
    sendSuccess(res, { message: 'Moments fetched successfully', data: view });
  };

  createMoment = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as MomentCreateBody;
    const view = await this.requireMoments().createMoment.execute({
      userId: auth.userId,
      emoji: body.emoji,
      title: body.title,
      note: body.note,
      occasionRef: body.occasionRef,
      occasionLabel: body.occasionLabel,
      occurredAt: body.occurredAt,
      mediaType: body.mediaType,
      mediaKey: body.mediaKey,
      category: body.category,
      template: body.template,
      locationName: body.locationName,
      latitude: body.latitude,
      longitude: body.longitude,
      capturedAt: body.capturedAt,
      locationSource: body.locationSource,
      stickers: body.stickers,
      media: body.media,
    });
    sendSuccess(res, { status: 201, message: 'Moment saved successfully', data: view });
  };

  respondToMoment = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MomentParams;
    const body = req.validated?.body as MomentResponseBody;
    const { respondToMoment } = this.dependencies;
    if (!respondToMoment) {
      throw new NotFoundError('Special moments are not available');
    }
    const view = await respondToMoment.execute({
      userId: auth.userId,
      momentId: params.momentId,
      favorite: body.favorite,
      reaction: body.reaction,
      comment: body.comment,
    });
    sendSuccess(res, { message: 'Moment updated successfully', data: view });
  };

  deleteMoment = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MomentParams;
    const view = await this.requireMoments().deleteMoment.execute({
      userId: auth.userId,
      momentId: params.momentId,
    });
    sendSuccess(res, { message: 'Moment deleted successfully', data: view });
  };

  createCustomOccasion = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as CustomOccasionBody;
    const view = await this.requireMoments().createCustomOccasion.execute({
      userId: auth.userId,
      emoji: body.emoji,
      label: body.label,
    });
    sendSuccess(res, { status: 201, message: 'Occasion created successfully', data: view });
  };

  deleteCustomOccasion = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as CustomOccasionParams;
    const view = await this.requireMoments().deleteCustomOccasion.execute({
      userId: auth.userId,
      occasionId: params.occasionId,
    });
    sendSuccess(res, { message: 'Occasion deleted successfully', data: view });
  };

  private requireMoments(): {
    getMoments: GetMoments;
    createMoment: CreateMoment;
    deleteMoment: DeleteMoment;
    createCustomOccasion: CreateCustomOccasion;
    deleteCustomOccasion: DeleteCustomOccasion;
  } {
    const { getMoments, createMoment, deleteMoment, createCustomOccasion, deleteCustomOccasion } =
      this.dependencies;
    if (
      !getMoments ||
      !createMoment ||
      !deleteMoment ||
      !createCustomOccasion ||
      !deleteCustomOccasion
    ) {
      throw new NotFoundError('Special moments are not available');
    }
    return {
      getMoments,
      createMoment,
      deleteMoment,
      createCustomOccasion,
      deleteCustomOccasion,
    };
  }

  wishlistView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const view = await this.requireWishlist().getWishlist.execute({ userId: auth.userId });
    sendSuccess(res, { message: 'Wishlist fetched successfully', data: view });
  };

  wishDetail = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const view = await this.requireWishlist().getWish.execute({
      userId: auth.userId,
      wishId: params.wishId,
    });
    sendSuccess(res, { message: 'Wish fetched successfully', data: view });
  };

  createWish = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as WishCreateBody;
    const view = await this.requireWishlist().createWish.execute({
      userId: auth.userId,
      ...body,
    });
    sendSuccess(res, { status: 201, message: 'Wish created successfully', data: view });
  };

  updateWish = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const body = req.validated?.body as WishUpdateBody;
    const view = await this.requireWishlist().updateWish.execute({
      userId: auth.userId,
      wishId: params.wishId,
      ...body,
    });
    sendSuccess(res, { message: 'Wish updated successfully', data: view });
  };

  deleteWish = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const view = await this.requireWishlist().deleteWish.execute({
      userId: auth.userId,
      wishId: params.wishId,
    });
    sendSuccess(res, { message: 'Wish deleted successfully', data: view });
  };

  changeWishStatus = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const body = req.validated?.body as WishStatusBody;
    const view = await this.requireWishlist().changeWishStatus.execute({
      userId: auth.userId,
      wishId: params.wishId,
      status: body.status,
    });
    sendSuccess(res, { message: 'Wish status updated successfully', data: view });
  };

  reactToWish = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const body = req.validated?.body as WishReactionBody;
    const view = await this.requireWishlist().reactToWish.execute({
      userId: auth.userId,
      wishId: params.wishId,
      reaction: body.reaction,
    });
    sendSuccess(res, { message: 'Wish reaction saved successfully', data: view });
  };

  removeWishReaction = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const view = await this.requireWishlist().removeWishReaction.execute({
      userId: auth.userId,
      wishId: params.wishId,
    });
    sendSuccess(res, { message: 'Wish reaction removed successfully', data: view });
  };

  commentOnWish = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const body = req.validated?.body as WishCommentBody;
    const view = await this.requireWishlist().commentOnWish.execute({
      userId: auth.userId,
      wishId: params.wishId,
      body: body.body,
    });
    sendSuccess(res, { status: 201, message: 'Wish comment added successfully', data: view });
  };

  deleteWishComment = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishCommentParams;
    const view = await this.requireWishlist().deleteWishComment.execute({
      userId: auth.userId,
      wishId: params.wishId,
      commentId: params.commentId,
    });
    sendSuccess(res, { message: 'Wish comment deleted successfully', data: view });
  };

  confirmWishMatch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishMatchParams;
    const view = await this.requireWishlist().confirmWishMatch.execute({
      userId: auth.userId,
      matchId: params.matchId,
    });
    sendSuccess(res, { message: 'Mutual dream confirmed successfully', data: view });
  };

  dismissWishMatch = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishMatchParams;
    const view = await this.requireWishlist().confirmWishMatch.execute({
      userId: auth.userId,
      matchId: params.matchId,
      dismiss: true,
    });
    sendSuccess(res, { message: 'Mutual dream dismissed successfully', data: view });
  };

  planWishSurprise = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const body = (req.validated?.body as WishSurpriseBody | undefined) ?? {};
    const view = await this.requireWishlist().planWishSurprise.execute({
      userId: auth.userId,
      wishId: params.wishId,
      status: body.status,
    });
    sendSuccess(res, { message: 'Surprise plan saved successfully', data: view });
  };

  endWishSurprise = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const view = await this.requireWishlist().endWishSurprise.execute({
      userId: auth.userId,
      wishId: params.wishId,
    });
    sendSuccess(res, { message: 'Surprise plan ended successfully', data: view });
  };

  randomWish = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const query = (req.validated?.query as WishRandomQuery | undefined) ?? {};
    const excludeIds = query.exclude
      ? query.exclude
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : [];
    const view = await this.requireWishlist().pickRandomWish.execute({
      userId: auth.userId,
      excludeIds,
    });
    sendSuccess(res, { message: 'Random wish picked successfully', data: view });
  };

  completeWish = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const body = (req.validated?.body as WishCompleteBody | undefined) ?? {};
    const view = await this.requireWishlist().completeWish.execute({
      userId: auth.userId,
      wishId: params.wishId,
      mediaKey: body.mediaKey,
      note: body.note,
    });
    sendSuccess(res, { message: 'Wish completed successfully', data: view });
  };

  planWishDate = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as WishParams;
    const body = req.validated?.body as WishPlanBody;
    const view = await this.requireWishlist().planWishDate.execute({
      userId: auth.userId,
      wishId: params.wishId,
      meetupAt: new Date(body.meetupAt),
    });
    sendSuccess(res, { message: 'Wish planned as a date successfully', data: view });
  };

  memoryMapView = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const query = (req.validated?.query as MapMemoryQuery | undefined) ?? {};
    const view = await this.requireMemoryMap().getMemoryMap.execute({
      userId: auth.userId,
      ...query,
    });
    sendSuccess(res, { message: 'Memory map fetched successfully', data: view });
  };

  memoryMapTimeline = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const query = (req.validated?.query as MapTimelineQuery | undefined) ?? {};
    const view = await this.requireMemoryMap().getMemoryTimeline.execute({
      userId: auth.userId,
      filter: query.filter,
    });
    sendSuccess(res, { message: 'Memory timeline fetched successfully', data: view });
  };

  memoryMapRelive = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const query = (req.validated?.query as MapReliveQuery | undefined) ?? {};
    const view = await this.requireMemoryMap().reliveMemoryDay.execute({
      userId: auth.userId,
      date: query.date,
    });
    sendSuccess(res, { message: 'Relive day fetched successfully', data: view });
  };

  searchMapPlaces = async (req: Request, res: Response): Promise<void> => {
    this.requireAuth(req);
    const query = req.validated?.query as MapPlaceSearchQuery;
    const places = await this.requireMemoryMap().searchMapPlaces.execute({ query: query.q });
    sendSuccess(res, { message: 'Places fetched successfully', data: places });
  };

  reverseMapPlace = async (req: Request, res: Response): Promise<void> => {
    this.requireAuth(req);
    const query = req.validated?.query as MapPlaceReverseQuery;
    const place = await this.requireMemoryMap().reverseMapPlace.execute(query);
    sendSuccess(res, { message: 'Place resolved successfully', data: place });
  };

  createMapMemory = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as MapMemoryCreateBody;
    const view = await this.requireMemoryMap().createMapMemory.execute({
      userId: auth.userId,
      ...body,
    });
    sendSuccess(res, { status: 201, message: 'Memory created successfully', data: view });
  };

  mapMemoryDetail = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MapMemoryParams;
    const view = await this.requireMemoryMap().getMapMemory.execute({
      userId: auth.userId,
      memoryId: params.memoryId,
    });
    sendSuccess(res, { message: 'Memory fetched successfully', data: view });
  };

  updateMapMemory = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MapMemoryParams;
    const body = req.validated?.body as MapMemoryUpdateBody;
    const view = await this.requireMemoryMap().updateMapMemory.execute({
      userId: auth.userId,
      memoryId: params.memoryId,
      ...body,
    });
    sendSuccess(res, { message: 'Memory updated successfully', data: view });
  };

  deleteMapMemory = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MapMemoryParams;
    const view = await this.requireMemoryMap().deleteMapMemory.execute({
      userId: auth.userId,
      memoryId: params.memoryId,
    });
    sendSuccess(res, { message: 'Memory deleted successfully', data: view });
  };

  addMapMemoryMedia = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MapMemoryParams;
    const body = req.validated?.body as MapMemoryMediaBody;
    const view = await this.requireMemoryMap().addMapMemoryMedia.execute({
      userId: auth.userId,
      memoryId: params.memoryId,
      media: body.media,
    });
    sendSuccess(res, { message: 'Memory media added successfully', data: view });
  };

  updateMapMemoryPrefs = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as MapPrefsBody;
    const view = await this.requireMemoryMap().updateMapMemoryPrefs.execute({
      userId: auth.userId,
      nearbyReminders: body.nearbyReminders,
    });
    sendSuccess(res, { message: 'Memory map preferences saved successfully', data: view });
  };

  createMapJourney = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const body = req.validated?.body as MapJourneyWriteBody;
    const view = await this.requireMemoryMap().createMapJourney.execute({
      userId: auth.userId,
      ...body,
    });
    sendSuccess(res, { status: 201, message: 'Journey created successfully', data: view });
  };

  updateMapJourney = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MapJourneyParams;
    const body = req.validated?.body as MapJourneyUpdateBody;
    const view = await this.requireMemoryMap().updateMapJourney.execute({
      userId: auth.userId,
      journeyId: params.journeyId,
      ...body,
    });
    sendSuccess(res, { message: 'Journey updated successfully', data: view });
  };

  deleteMapJourney = async (req: Request, res: Response): Promise<void> => {
    const auth = this.requireAuth(req);
    const params = req.validated?.params as MapJourneyParams;
    const view = await this.requireMemoryMap().deleteMapJourney.execute({
      userId: auth.userId,
      journeyId: params.journeyId,
    });
    sendSuccess(res, { message: 'Journey deleted successfully', data: view });
  };

  private requireWishlist(): {
    getWishlist: GetWishlist;
    getWish: GetWish;
    createWish: CreateWish;
    updateWish: UpdateWish;
    deleteWish: DeleteWish;
    changeWishStatus: ChangeWishStatus;
    reactToWish: ReactToWish;
    removeWishReaction: RemoveWishReaction;
    commentOnWish: CommentOnWish;
    deleteWishComment: DeleteWishComment;
    confirmWishMatch: ConfirmWishMatch;
    planWishSurprise: PlanWishSurprise;
    endWishSurprise: EndWishSurprise;
    pickRandomWish: PickRandomWish;
    completeWish: CompleteWish;
    planWishDate: PlanWishDate;
  } {
    const deps = this.dependencies;
    if (
      !deps.getWishlist ||
      !deps.getWish ||
      !deps.createWish ||
      !deps.updateWish ||
      !deps.deleteWish ||
      !deps.changeWishStatus ||
      !deps.reactToWish ||
      !deps.removeWishReaction ||
      !deps.commentOnWish ||
      !deps.deleteWishComment ||
      !deps.confirmWishMatch ||
      !deps.planWishSurprise ||
      !deps.endWishSurprise ||
      !deps.pickRandomWish ||
      !deps.completeWish ||
      !deps.planWishDate
    ) {
      throw new NotFoundError('Wishlist is not available');
    }
    return {
      getWishlist: deps.getWishlist,
      getWish: deps.getWish,
      createWish: deps.createWish,
      updateWish: deps.updateWish,
      deleteWish: deps.deleteWish,
      changeWishStatus: deps.changeWishStatus,
      reactToWish: deps.reactToWish,
      removeWishReaction: deps.removeWishReaction,
      commentOnWish: deps.commentOnWish,
      deleteWishComment: deps.deleteWishComment,
      confirmWishMatch: deps.confirmWishMatch,
      planWishSurprise: deps.planWishSurprise,
      endWishSurprise: deps.endWishSurprise,
      pickRandomWish: deps.pickRandomWish,
      completeWish: deps.completeWish,
      planWishDate: deps.planWishDate,
    };
  }

  private requireMemoryMap(): {
    getMemoryMap: GetMemoryMap;
    getMapMemory: GetMapMemory;
    createMapMemory: CreateMapMemory;
    updateMapMemory: UpdateMapMemory;
    deleteMapMemory: DeleteMapMemory;
    addMapMemoryMedia: AddMapMemoryMedia;
    getMemoryTimeline: GetMemoryTimeline;
    reliveMemoryDay: ReliveMemoryDay;
    searchMapPlaces: SearchMapPlaces;
    reverseMapPlace: ReverseMapPlace;
    createMapJourney: CreateMapJourney;
    updateMapJourney: UpdateMapJourney;
    deleteMapJourney: DeleteMapJourney;
    updateMapMemoryPrefs: UpdateMapMemoryPrefs;
  } {
    const deps = this.dependencies;
    if (
      !deps.getMemoryMap ||
      !deps.getMapMemory ||
      !deps.createMapMemory ||
      !deps.updateMapMemory ||
      !deps.deleteMapMemory ||
      !deps.addMapMemoryMedia ||
      !deps.getMemoryTimeline ||
      !deps.reliveMemoryDay ||
      !deps.searchMapPlaces ||
      !deps.reverseMapPlace ||
      !deps.createMapJourney ||
      !deps.updateMapJourney ||
      !deps.deleteMapJourney ||
      !deps.updateMapMemoryPrefs
    ) {
      throw new NotFoundError('Memory map is not available');
    }
    return {
      getMemoryMap: deps.getMemoryMap,
      getMapMemory: deps.getMapMemory,
      createMapMemory: deps.createMapMemory,
      updateMapMemory: deps.updateMapMemory,
      deleteMapMemory: deps.deleteMapMemory,
      addMapMemoryMedia: deps.addMapMemoryMedia,
      getMemoryTimeline: deps.getMemoryTimeline,
      reliveMemoryDay: deps.reliveMemoryDay,
      searchMapPlaces: deps.searchMapPlaces,
      reverseMapPlace: deps.reverseMapPlace,
      createMapJourney: deps.createMapJourney,
      updateMapJourney: deps.updateMapJourney,
      deleteMapJourney: deps.deleteMapJourney,
      updateMapMemoryPrefs: deps.updateMapMemoryPrefs,
    };
  }

  private requireCapsules(): {
    getCapsules: GetCapsules;
    createCapsule: CreateCapsule;
    openCapsule: OpenCapsule;
    deleteCapsule: DeleteCapsule;
  } {
    const { getCapsules, createCapsule, openCapsule, deleteCapsule } = this.dependencies;
    if (!getCapsules || !createCapsule || !openCapsule || !deleteCapsule) {
      throw new NotFoundError('Time capsules are not available');
    }
    return { getCapsules, createCapsule, openCapsule, deleteCapsule };
  }

  private requireDecide(): {
    getDecisionView: GetDecisionView;
    addDecisionIdea: AddDecisionIdea;
    deleteDecisionIdea: DeleteDecisionIdea;
    askDecision: AskDecision;
    acceptDecision: AcceptDecision;
    spinDecision: SpinDecision;
    resetDecision: ResetDecision;
    freshDecideRound: FreshDecideRound;
    getDecideHistory: GetDecideHistory;
  } {
    const {
      getDecisionView,
      addDecisionIdea,
      deleteDecisionIdea,
      askDecision,
      acceptDecision,
      spinDecision,
      resetDecision,
      freshDecideRound,
      getDecideHistory,
    } = this.dependencies;
    if (
      !getDecisionView ||
      !addDecisionIdea ||
      !deleteDecisionIdea ||
      !askDecision ||
      !acceptDecision ||
      !spinDecision ||
      !resetDecision ||
      !freshDecideRound ||
      !getDecideHistory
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
      freshDecideRound,
      getDecideHistory,
    };
  }

  private requireWatchParty(): {
    getWatchParty: GetWatchParty;
    setWatchShow: SetWatchShow;
    setWatchReady: SetWatchReady;
    startWatchCountdown: StartWatchCountdown;
    resetWatchParty: ResetWatchParty;
  } {
    const { getWatchParty, setWatchShow, setWatchReady, startWatchCountdown, resetWatchParty } =
      this.dependencies;
    if (
      !getWatchParty ||
      !setWatchShow ||
      !setWatchReady ||
      !startWatchCountdown ||
      !resetWatchParty
    ) {
      throw new NotFoundError('Watch party is not available');
    }
    return {
      getWatchParty,
      setWatchShow,
      setWatchReady,
      startWatchCountdown,
      resetWatchParty,
    };
  }

  private requireTrivia(): {
    getTrivia: GetTrivia;
    startTriviaRound: StartTriviaRound;
    answerTrivia: AnswerTrivia;
    nextTrivia: NextTrivia;
    resetTrivia: ResetTrivia;
    createTriviaQuestion: CreateTriviaQuestion;
  } {
    const {
      getTrivia,
      startTriviaRound,
      answerTrivia,
      nextTrivia,
      resetTrivia,
      createTriviaQuestion,
    } = this.dependencies;
    if (
      !getTrivia ||
      !startTriviaRound ||
      !answerTrivia ||
      !nextTrivia ||
      !resetTrivia ||
      !createTriviaQuestion
    ) {
      throw new NotFoundError('Couple trivia is not available');
    }
    return {
      getTrivia,
      startTriviaRound,
      answerTrivia,
      nextTrivia,
      resetTrivia,
      createTriviaQuestion,
    };
  }

  private requireTelepathy(): {
    getTelepathy: GetTelepathy;
    startTelepathy: StartTelepathy;
    submitTelepathy: SubmitTelepathyEntry;
    nextTelepathy: NextTelepathy;
    resetTelepathy: ResetTelepathy;
  } {
    const { getTelepathy, startTelepathy, submitTelepathy, nextTelepathy, resetTelepathy } =
      this.dependencies;
    if (!getTelepathy || !startTelepathy || !submitTelepathy || !nextTelepathy || !resetTelepathy) {
      throw new NotFoundError('Telepathy is not available');
    }
    return {
      getTelepathy,
      startTelepathy,
      submitTelepathy,
      nextTelepathy,
      resetTelepathy,
    };
  }

  private requireScratch(): {
    getScratch: GetScratch;
    dealScratch: DealScratch;
    reportScratchProgress: ReportScratchProgress;
    revealScratch: RevealScratch;
    setScratchFoil: SetScratchFoil;
    resetScratch: ResetScratch;
    freshScratch: FreshScratch;
    setScratchBirthday: SetScratchBirthday;
    createPartnerScratch: CreatePartnerScratch;
    dealDailyScratch: DealDailyScratch;
    dealOccasionScratch: DealOccasionScratch;
    getScratchHistory: GetScratchHistory;
  } {
    const {
      getScratch,
      dealScratch,
      reportScratchProgress,
      revealScratch,
      setScratchFoil,
      resetScratch,
      freshScratch,
      setScratchBirthday,
      createPartnerScratch,
      dealDailyScratch,
      dealOccasionScratch,
      getScratchHistory,
    } = this.dependencies;
    if (
      !getScratch ||
      !dealScratch ||
      !reportScratchProgress ||
      !revealScratch ||
      !setScratchFoil ||
      !resetScratch ||
      !freshScratch ||
      !setScratchBirthday ||
      !createPartnerScratch ||
      !dealDailyScratch ||
      !dealOccasionScratch ||
      !getScratchHistory
    ) {
      throw new NotFoundError('Scratch-off is not available');
    }
    return {
      getScratch,
      dealScratch,
      reportScratchProgress,
      revealScratch,
      setScratchFoil,
      resetScratch,
      freshScratch,
      setScratchBirthday,
      createPartnerScratch,
      dealDailyScratch,
      dealOccasionScratch,
      getScratchHistory,
    };
  }

  private requireSplitSnap(): {
    getSplitSnap: GetSplitSnap;
    startSplitSnap: StartSplitSnap;
    submitSplitSnap: SubmitSplitSnap;
    resetSplitSnap: ResetSplitSnap;
    getSplitSnapTimeline: GetSplitSnapTimeline;
    setSplitSnapVault: SetSplitSnapVault;
  } {
    const {
      getSplitSnap,
      startSplitSnap,
      submitSplitSnap,
      resetSplitSnap,
      getSplitSnapTimeline,
      setSplitSnapVault,
    } = this.dependencies;
    if (
      !getSplitSnap ||
      !startSplitSnap ||
      !submitSplitSnap ||
      !resetSplitSnap ||
      !getSplitSnapTimeline ||
      !setSplitSnapVault
    ) {
      throw new NotFoundError('Split-snap is not available');
    }
    return {
      getSplitSnap,
      startSplitSnap,
      submitSplitSnap,
      resetSplitSnap,
      getSplitSnapTimeline,
      setSplitSnapVault,
    };
  }

  private requireCoDraw(): {
    getCoDraw: GetCoDraw;
    addCoDrawStroke: AddCoDrawStroke;
    undoCoDrawStroke: UndoCoDrawStroke;
    clearCoDraw: ClearCoDraw;
  } {
    const { getCoDraw, addCoDrawStroke, undoCoDrawStroke, clearCoDraw } = this.dependencies;
    if (!getCoDraw || !addCoDrawStroke || !undoCoDrawStroke || !clearCoDraw) {
      throw new NotFoundError('Co-draw is not available');
    }
    return { getCoDraw, addCoDrawStroke, undoCoDrawStroke, clearCoDraw };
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
