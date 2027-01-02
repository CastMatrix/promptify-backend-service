import type { Redis } from 'ioredis';
import type { Logger } from 'pino';
import type { Sequelize } from 'sequelize';
import type { AppConfig } from '@/config/env';
import { createSequelize } from '@/config/database';
import { createBullRedis, createRedisClient } from '@/config/redis';
import { createJwtSigningConfig } from '@/config/jwt';
import { initializeModels } from '@/shared/infrastructure/database/initialize-models';
import { SequelizeUnitOfWork } from '@/shared/infrastructure/database/unit-of-work';
import { RedisCache } from '@/shared/infrastructure/cache/redis-cache';
import { InProcessEventDispatcher } from '@/events/event-dispatcher';
import { startWorkers } from '@/app/register-workers';
import { ROLE_ADMIN, ROLE_USER } from '@/shared/constants/auth';
import { EmailNotificationQueue } from '@/queues/email-notifications.queue';
import { HomeCleanupQueue } from '@/queues/home-cleanup.queue';
import { SequelizeUserRepository } from '@/modules/users/infrastructure/persistence/repositories/sequelize-user.repository';
import { ListUsers } from '@/modules/users/application/use-cases/list-users';
import { GetUser } from '@/modules/users/application/use-cases/get-user';
import { UpdateUser } from '@/modules/users/application/use-cases/update-user';
import { DeleteUser } from '@/modules/users/application/use-cases/delete-user';
import { UserController } from '@/modules/users/presentation/controllers/user.controller';
import { SequelizeRoleRepository } from '@/modules/roles/infrastructure/persistence/repositories/sequelize-role.repository';
import { AuthorizationService } from '@/modules/roles/application/services/authorization.service';
import {
  AssignRole,
  ListPermissions,
  ListRoles,
  RemoveRole,
} from '@/modules/roles/application/use-cases/manage-roles';
import { RoleController } from '@/modules/roles/presentation/controllers/role.controller';
import { SequelizeSessionRepository } from '@/modules/auth/infrastructure/persistence/repositories/sequelize-session.repository';
import { SequelizeRefreshTokenRepository } from '@/modules/auth/infrastructure/persistence/repositories/sequelize-refresh-token.repository';
import { SequelizeOAuthAccountRepository } from '@/modules/auth/infrastructure/persistence/repositories/sequelize-oauth-account.repository';
import { Argon2PasswordHasher } from '@/modules/auth/infrastructure/security/argon2-password-hasher';
import { JwtTokenService } from '@/modules/auth/infrastructure/security/jwt-token-service';
import { AuthSessionTerminator } from '@/modules/auth/infrastructure/security/auth-session-terminator';
import { GoogleOAuthClientImpl } from '@/modules/auth/infrastructure/oauth/google-oauth-client';
import type { GoogleOAuthClient } from '@/modules/auth/application/interfaces/google-oauth-client';
import type { TokenService } from '@/modules/auth/application/interfaces/token-service';
import { SessionIssuer } from '@/modules/auth/application/services/session-issuer';
import { RegisterUser } from '@/modules/auth/application/use-cases/register-user';
import { LoginUser } from '@/modules/auth/application/use-cases/login-user';
import { RefreshSession } from '@/modules/auth/application/use-cases/refresh-session';
import { Logout, LogoutAll } from '@/modules/auth/application/use-cases/logout';
import { GetCurrentUser } from '@/modules/auth/application/use-cases/get-current-user';
import {
  BeginGoogleOAuth,
  CompleteGoogleOAuth,
} from '@/modules/auth/application/use-cases/google-oauth';
import { AuthController } from '@/modules/auth/presentation/controllers/auth.controller';
import { SequelizeCoupleRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-couple.repository';
import { AnswerDailyQuestion } from '@/modules/couples/application/use-cases/daily-question';
import { GetDailyQuestion } from '@/modules/couples/application/use-cases/daily-question';
import {
  CreateHome,
  GetCurrentHome,
  JoinHome,
  TouchPresence,
  UnlinkHome,
  UpdateDistance,
  UpdateMood,
} from '@/modules/couples/application/use-cases/home-lifecycle';
import {
  CreateMemory,
  CreateSnapUpload,
  ListMemories,
  ReactToMemory,
} from '@/modules/couples/application/use-cases/memories';
import {
  CreateMilestone,
  ListMilestones,
  UpsertMeetup,
} from '@/modules/couples/application/use-cases/meetup-milestones';
import { CoupleController } from '@/modules/couples/presentation/controllers/couple.controller';
import {
  GetDistanceView,
  LocationViews,
  StopSharing,
  UpdateLocation,
} from '@/modules/couples/application/use-cases/location';
import {
  BatteryViews,
  GetBatteryView,
  UpdateBattery,
} from '@/modules/couples/application/use-cases/battery';
import {
  AcceptDecision,
  AddDecisionIdea,
  AskDecision,
  DecisionViews,
  DeleteDecisionIdea,
  FreshDecideRound,
  GetDecideHistory,
  GetDecisionView,
  ResetDecision,
  SpinDecision,
} from '@/modules/couples/application/use-cases/decision';
import {
  CapsuleViews,
  CreateCapsule,
  DeleteCapsule,
  GetCapsules,
  OpenCapsule,
} from '@/modules/couples/application/use-cases/capsule';
import {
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
  WishlistViews,
} from '@/modules/couples/application/use-cases/wishlist';
import {
  AddMapMemoryMedia,
  CreateMapJourney,
  CreateMapMemory,
  DeleteMapJourney,
  DeleteMapMemory,
  GetMapMemory,
  GetMemoryMap,
  GetMemoryTimeline,
  MemoryMapViews,
  ReliveMemoryDay,
  ReverseMapPlace,
  SearchMapPlaces,
  UpdateMapJourney,
  UpdateMapMemory,
  UpdateMapMemoryPrefs,
} from '@/modules/couples/application/use-cases/memory-map';
import {
  CreateCustomOccasion,
  CreateMoment,
  DeleteCustomOccasion,
  DeleteMoment,
  GetMoments,
  MomentViews,
  RespondToMoment,
} from '@/modules/couples/application/use-cases/moment';
import {
  RelayWalkieSignal,
  SetWalkiePresence,
} from '@/modules/couples/application/use-cases/walkie';
import {
  GetWatchParty,
  ResetWatchParty,
  SetWatchReady,
  SetWatchShow,
  StartWatchCountdown,
  WatchPartyViews,
} from '@/modules/couples/application/use-cases/watch-party';
import {
  AnswerTrivia,
  CreateTriviaQuestion,
  GetTrivia,
  NextTrivia,
  ResetTrivia,
  StartTriviaRound,
  TriviaViews,
} from '@/modules/couples/application/use-cases/trivia';
import {
  GetTelepathy,
  NextTelepathy,
  ResetTelepathy,
  StartTelepathy,
  SubmitTelepathyEntry,
  TelepathyViews,
} from '@/modules/couples/application/use-cases/telepathy';
import {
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
  ScratchViews,
  SetScratchBirthday,
  SetScratchFoil,
} from '@/modules/couples/application/use-cases/scratch';
import {
  GetSplitSnap,
  GetSplitSnapTimeline,
  ResetSplitSnap,
  SetSplitSnapVault,
  SplitSnapViews,
  StartSplitSnap,
  SubmitSplitSnap,
} from '@/modules/couples/application/use-cases/split-snap';
import {
  AddCoDrawStroke,
  ClearCoDraw,
  CoDrawPresence,
  CoDrawViews,
  EndCoDrawLive,
  GetCoDraw,
  RelayCoDrawLive,
  SetCoDrawPresence,
  UndoCoDrawStroke,
} from '@/modules/couples/application/use-cases/codraw';
import { CoDrawGateway } from '@/modules/couples/presentation/realtime/codraw.gateway';
import { SequelizeLocationRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-location.repository';
import { SequelizeBatteryRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-battery.repository';
import { SequelizeDecisionRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-decision.repository';
import { SequelizeWatchPartyRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-watch-party.repository';
import {
  SequelizeTriviaQuestionRepository,
  SequelizeTriviaSessionRepository,
} from '@/modules/couples/infrastructure/persistence/repositories/sequelize-trivia.repository';
import {
  SequelizeTelepathyPromptRepository,
  SequelizeTelepathySessionRepository,
} from '@/modules/couples/infrastructure/persistence/repositories/sequelize-telepathy.repository';
import {
  SequelizeScratchSessionRepository,
  SequelizeScratchSurpriseRepository,
} from '@/modules/couples/infrastructure/persistence/repositories/sequelize-scratch.repository';
import {
  SequelizeSplitSnapMemoryRepository,
  SequelizeSplitSnapSessionRepository,
} from '@/modules/couples/infrastructure/persistence/repositories/sequelize-split-snap.repository';
import { SequelizeCoDrawSessionRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-codraw.repository';
import { SequelizeCapsuleRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-capsule.repository';
import { SequelizeWishlistRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-wishlist.repository';
import { SequelizeMemoryMapRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-memory-map.repository';
import {
  SequelizeCustomOccasionRepository,
  SequelizeMomentRepository,
} from '@/modules/couples/infrastructure/persistence/repositories/sequelize-moment.repository';
import { NominatimGeocoder } from '@/modules/couples/infrastructure/adapters/nominatim-geocoder';
import { LocationGateway } from '@/modules/couples/presentation/realtime/location.gateway';
import { BatteryGateway } from '@/modules/couples/presentation/realtime/battery.gateway';
import { WalkieGateway } from '@/modules/couples/presentation/realtime/walkie.gateway';
import { SendHaptic } from '@/modules/couples/application/use-cases/haptic';
import { HapticGateway } from '@/modules/couples/presentation/realtime/haptic.gateway';
import { SequelizeChatRepository } from '@/modules/couples/infrastructure/persistence/repositories/sequelize-chat.repository';
import {
  DeleteChatMessage,
  EditChatMessage,
  GetChatSummary,
  ListChatMessages,
  MarkChatRead,
  SendChatMessage,
} from '@/modules/couples/application/use-cases/chat';
import { ChatController } from '@/modules/couples/presentation/controllers/chat.controller';
import { ChatGateway } from '@/modules/couples/presentation/realtime/chat.gateway';
import { GetPartnerWeather } from '@/modules/couples/application/use-cases/weather';
import { DemoWeatherProvider } from '@/modules/couples/infrastructure/adapters/demo-weather-provider';
import { OpenMeteoWeatherProvider } from '@/modules/couples/infrastructure/adapters/open-meteo-provider';
import { CallSpotify } from '@/modules/spotify/application/use-cases/call-spotify';
import {
  CompleteSpotify,
  ConnectSpotify,
  DisconnectSpotify,
  GetSpotifyConnection,
} from '@/modules/spotify/application/use-cases/spotify-account';
import { RedisOAuthStateStore } from '@/modules/spotify/infrastructure/redis-oauth-state-store';
import { SequelizeSpotifyConnectionRepository } from '@/modules/spotify/infrastructure/persistence/repositories/sequelize-spotify-connection.repository';
import { SpotifyWebClient } from '@/modules/spotify/infrastructure/spotify-web-client';
import { SpotifyController } from '@/modules/spotify/presentation/controllers/spotify.controller';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { SessionRepository } from '@/modules/auth/domain/repositories/session-repository';
import { RedisIdempotencyStore } from '@/shared/infrastructure/cache/redis-idempotency-store';
import type { ObjectStorage } from '@/shared/application/interfaces/object-storage';
import { createObjectStorage } from '@/shared/infrastructure/storage/create-object-storage';
import { S3ObjectStorage } from '@/shared/infrastructure/storage/s3-object-storage';
import { SocketIoHub, homeRoom } from '@/app/realtime/socket-hub';
import { GetAppConfig } from '@/modules/app-config/application/use-cases/get-app-config';
import { AppConfigController } from '@/modules/app-config/presentation/controllers/app-config.controller';
import { SequelizePushDeviceRepository } from '@/modules/notifications/infrastructure/persistence/sequelize-push-device.repository';
import {
  FcmPushSender,
  LoggingPushSender,
} from '@/modules/notifications/infrastructure/fcm-push-sender';
import {
  PushNotificationService,
  RegisterPushToken,
  UnregisterPushToken,
} from '@/modules/notifications/application/use-cases/push-tokens';
import { PushTokenController } from '@/modules/notifications/presentation/push-token.controller';
import { VINYL_LIMITS } from '@/modules/vinyl/domain/rules';
import { SequelizeVinylRepository } from '@/modules/vinyl/infrastructure/persistence/repositories/sequelize-vinyl.repository';
import { CoupleHomeDirectory } from '@/modules/vinyl/infrastructure/adapters/couple-home-directory';
import { RecordPresenter } from '@/modules/vinyl/application/views';
import { CreateUpload } from '@/modules/vinyl/application/use-cases/create-upload';
import {
  CreateRecord,
  DeleteRecord,
  GetRecord,
  ListRecords,
  UpdateRecord,
} from '@/modules/vinyl/application/use-cases/records';
import { AddTrack, RemoveTrack } from '@/modules/vinyl/application/use-cases/tracks';
import { CompleteRecord, SendRecord } from '@/modules/vinyl/application/use-cases/delivery';
import {
  ApplyPlaybackCommand,
  GetPlaybackState,
} from '@/modules/vinyl/application/use-cases/playback';
import { VinylController } from '@/modules/vinyl/presentation/controllers/vinyl.controller';
import { VinylGateway } from '@/modules/vinyl/presentation/realtime/vinyl.gateway';

export interface AppContainer {
  config: AppConfig;
  logger: Logger;
  sequelize: Sequelize;
  redis: Redis;
  tokenService: TokenService;
  sessionRepository: SessionRepository;
  userRepository: UserRepository;
  authorizationService: AuthorizationService;
  authController: AuthController;
  userController: UserController;
  coupleController: CoupleController;
  chatController: ChatController;
  spotifyController: SpotifyController;
  roleController: RoleController;
  appConfigController: AppConfigController;
  pushTokenController: PushTokenController;
  /** Null when VINYL_RECORDS_ENABLED is false. */
  vinylController: VinylController | null;
  /** Null when Listen Together is off. */
  vinylGateway: VinylGateway | null;
  /** Null when LOCATION_SHARING_ENABLED is false. */
  locationGateway: LocationGateway | null;
  /** Null when BATTERY_TOGETHER_ENABLED is false. */
  batteryGateway: BatteryGateway | null;
  /** Null when WALKIE_TALKIE_ENABLED is false. */
  walkieGateway: WalkieGateway | null;
  /** Null when CODRAW_ENABLED is false. */
  coDrawGateway: CoDrawGateway | null;
  /** Always constructed; registered whenever the realtime server attaches. */
  hapticGateway: HapticGateway;
  /** Always constructed; registered whenever the realtime server attaches. */
  chatGateway: ChatGateway;
  objectStorage: ObjectStorage | null;
  realtime: SocketIoHub;
  emailQueue: EmailNotificationQueue;
  close: () => Promise<void>;
}

export interface ContainerOverrides {
  googleOAuth?: GoogleOAuthClient;
  objectStorage?: ObjectStorage | null;
}

async function safeQuit(client: Redis): Promise<void> {
  try {
    if (client.status === 'end' || client.status === 'close') {
      return;
    }
    await client.quit();
  } catch {
    client.disconnect();
  }
}

export async function createContainer(
  config: AppConfig,
  logger: Logger,
  overrides: ContainerOverrides = {},
): Promise<AppContainer> {
  const sequelize = createSequelize(config, logger);
  const redis = createRedisClient(config);
  const queueRedis = createBullRedis(config);
  redis.on('error', (error: Error) => {
    logger.error({ err: error }, 'redis client error');
  });
  queueRedis.on('error', (error: Error) => {
    logger.error({ err: error }, 'queue redis error');
  });

  await sequelize.authenticate();
  await redis.ping();
  initializeModels(sequelize);

  const unitOfWork = new SequelizeUnitOfWork(sequelize);
  const cache = new RedisCache(redis);
  const userRepository = new SequelizeUserRepository(sequelize);
  const roleRepository = new SequelizeRoleRepository(sequelize);
  const sessionRepository = new SequelizeSessionRepository();
  const refreshTokenRepository = new SequelizeRefreshTokenRepository();
  const oauthAccountRepository = new SequelizeOAuthAccountRepository();
  const passwordHasher = await Argon2PasswordHasher.create(config.argon2);
  const tokenService = new JwtTokenService(createJwtSigningConfig(config));
  const googleOAuth = overrides.googleOAuth ?? new GoogleOAuthClientImpl(config.google);
  const authorizationService = new AuthorizationService({
    roles: roleRepository,
    cache,
    ttlSeconds: config.permissionCacheTtlSeconds,
    logger,
  });
  const sessionIssuer = new SessionIssuer({
    unitOfWork,
    users: userRepository,
    sessions: sessionRepository,
    refreshTokens: refreshTokenRepository,
    tokens: tokenService,
    roles: roleRepository,
    refreshExpiresIn: config.jwt.refreshExpiresIn,
    accessExpiresIn: config.jwt.accessExpiresIn,
  });
  const events = new InProcessEventDispatcher(logger);
  const emailQueue = new EmailNotificationQueue(queueRedis, config, logger);
  events.register('user.registered', emailQueue);
  const homeCleanupQueue = new HomeCleanupQueue(queueRedis, config, logger);

  const userRole = await roleRepository.findByName(ROLE_USER);
  const adminRole = await roleRepository.findByName(ROLE_ADMIN);
  if (!userRole || !adminRole) {
    throw new Error(
      'RBAC seed data is missing. Run npm run db:seed before starting the application.',
    );
  }

  const registerUser = new RegisterUser({
    unitOfWork,
    users: userRepository,
    roles: roleRepository,
    passwordHasher,
    sessionIssuer,
    events,
  });
  const loginUser = new LoginUser({ users: userRepository, passwordHasher, sessionIssuer });
  const refreshSession = new RefreshSession({
    unitOfWork,
    users: userRepository,
    sessions: sessionRepository,
    refreshTokens: refreshTokenRepository,
    tokens: tokenService,
    roles: roleRepository,
    events,
    accessExpiresIn: config.jwt.accessExpiresIn,
    reuseGraceMs: config.refreshReuseGraceMs,
  });
  const logout = new Logout({
    unitOfWork,
    sessions: sessionRepository,
    refreshTokens: refreshTokenRepository,
  });
  const logoutAll = new LogoutAll({
    unitOfWork,
    sessions: sessionRepository,
    refreshTokens: refreshTokenRepository,
  });
  const getCurrentUser = new GetCurrentUser({ users: userRepository, roles: roleRepository });
  const beginGoogleOAuth = new BeginGoogleOAuth(googleOAuth);
  const completeGoogleOAuth = new CompleteGoogleOAuth({
    google: googleOAuth,
    unitOfWork,
    users: userRepository,
    roles: roleRepository,
    oauthAccounts: oauthAccountRepository,
    sessionIssuer,
    events,
  });

  const authController = new AuthController({
    config,
    registerUser,
    loginUser,
    refreshSession,
    logout,
    logoutAll,
    getCurrentUser,
    beginGoogleOAuth,
    completeGoogleOAuth,
  });
  const objectStorage =
    overrides.objectStorage !== undefined ? overrides.objectStorage : createObjectStorage(config);
  const resolveAvatarUrl = async (avatarKey: string): Promise<string | null> =>
    objectStorage ? objectStorage.createDownloadUrl(avatarKey, config.mediaUrlTtlSeconds) : null;
  const userController = new UserController({
    listUsers: new ListUsers(userRepository),
    getUser: new GetUser(userRepository),
    updateUser: new UpdateUser({
      users: userRepository,
      storage: objectStorage,
      urlTtlSeconds: config.mediaUrlTtlSeconds,
    }),
    deleteUser: new DeleteUser({
      unitOfWork,
      users: userRepository,
      roles: roleRepository,
      sessions: new AuthSessionTerminator(sessionRepository, refreshTokenRepository),
      invalidateAccess: (userId) => authorizationService.invalidate(userId),
    }),
  });
  const couples = new SequelizeCoupleRepository(sequelize);
  const realtime = new SocketIoHub();
  let locationGateway: LocationGateway | null = null;
  let getLocationView: GetDistanceView | undefined;
  let reportLocation: UpdateLocation | undefined;
  let stopLocationSharing: StopSharing | undefined;
  let getPartnerWeather: GetPartnerWeather | undefined;
  let batteryGateway: BatteryGateway | null = null;
  let walkieGateway: WalkieGateway | null = null;
  let coDrawGateway: CoDrawGateway | null = null;
  let getBatteryView: GetBatteryView | undefined;
  let reportBattery: UpdateBattery | undefined;
  let getDecisionView: GetDecisionView | undefined;
  let addDecisionIdea: AddDecisionIdea | undefined;
  let deleteDecisionIdea: DeleteDecisionIdea | undefined;
  let askDecision: AskDecision | undefined;
  let acceptDecision: AcceptDecision | undefined;
  let spinDecision: SpinDecision | undefined;
  let resetDecision: ResetDecision | undefined;
  let freshDecideRound: FreshDecideRound | undefined;
  let getDecideHistory: GetDecideHistory | undefined;
  let getCapsules: GetCapsules | undefined;
  let createCapsule: CreateCapsule | undefined;
  let openCapsule: OpenCapsule | undefined;
  let deleteCapsule: DeleteCapsule | undefined;
  let getMoments: GetMoments | undefined;
  let createMoment: CreateMoment | undefined;
  let deleteMoment: DeleteMoment | undefined;
  let respondToMoment: RespondToMoment | undefined;
  let createCustomOccasion: CreateCustomOccasion | undefined;
  let deleteCustomOccasion: DeleteCustomOccasion | undefined;
  let getWishlist: GetWishlist | undefined;
  let getWish: GetWish | undefined;
  let createWish: CreateWish | undefined;
  let updateWish: UpdateWish | undefined;
  let deleteWish: DeleteWish | undefined;
  let changeWishStatus: ChangeWishStatus | undefined;
  let reactToWish: ReactToWish | undefined;
  let removeWishReaction: RemoveWishReaction | undefined;
  let commentOnWish: CommentOnWish | undefined;
  let deleteWishComment: DeleteWishComment | undefined;
  let confirmWishMatch: ConfirmWishMatch | undefined;
  let planWishSurprise: PlanWishSurprise | undefined;
  let endWishSurprise: EndWishSurprise | undefined;
  let pickRandomWish: PickRandomWish | undefined;
  let completeWish: CompleteWish | undefined;
  let planWishDate: PlanWishDate | undefined;
  let getMemoryMap: GetMemoryMap | undefined;
  let getMapMemory: GetMapMemory | undefined;
  let createMapMemory: CreateMapMemory | undefined;
  let updateMapMemory: UpdateMapMemory | undefined;
  let deleteMapMemory: DeleteMapMemory | undefined;
  let addMapMemoryMedia: AddMapMemoryMedia | undefined;
  let getMemoryTimeline: GetMemoryTimeline | undefined;
  let reliveMemoryDay: ReliveMemoryDay | undefined;
  let searchMapPlaces: SearchMapPlaces | undefined;
  let reverseMapPlace: ReverseMapPlace | undefined;
  let createMapJourney: CreateMapJourney | undefined;
  let updateMapJourney: UpdateMapJourney | undefined;
  let deleteMapJourney: DeleteMapJourney | undefined;
  let updateMapMemoryPrefs: UpdateMapMemoryPrefs | undefined;
  let getWatchParty: GetWatchParty | undefined;
  let setWatchShow: SetWatchShow | undefined;
  let setWatchReady: SetWatchReady | undefined;
  let startWatchCountdown: StartWatchCountdown | undefined;
  let resetWatchParty: ResetWatchParty | undefined;
  let getTrivia: GetTrivia | undefined;
  let startTriviaRound: StartTriviaRound | undefined;
  let answerTrivia: AnswerTrivia | undefined;
  let nextTrivia: NextTrivia | undefined;
  let resetTrivia: ResetTrivia | undefined;
  let createTriviaQuestion: CreateTriviaQuestion | undefined;
  let getTelepathy: GetTelepathy | undefined;
  let startTelepathy: StartTelepathy | undefined;
  let submitTelepathy: SubmitTelepathyEntry | undefined;
  let nextTelepathy: NextTelepathy | undefined;
  let resetTelepathy: ResetTelepathy | undefined;
  let getScratch: GetScratch | undefined;
  let dealScratch: DealScratch | undefined;
  let reportScratchProgress: ReportScratchProgress | undefined;
  let revealScratch: RevealScratch | undefined;
  let setScratchFoil: SetScratchFoil | undefined;
  let resetScratch: ResetScratch | undefined;
  let freshScratch: FreshScratch | undefined;
  let setScratchBirthday: SetScratchBirthday | undefined;
  let createPartnerScratch: CreatePartnerScratch | undefined;
  let dealDailyScratch: DealDailyScratch | undefined;
  let dealOccasionScratch: DealOccasionScratch | undefined;
  let getScratchHistory: GetScratchHistory | undefined;
  let getSplitSnap: GetSplitSnap | undefined;
  let startSplitSnap: StartSplitSnap | undefined;
  let submitSplitSnap: SubmitSplitSnap | undefined;
  let resetSplitSnap: ResetSplitSnap | undefined;
  let getSplitSnapTimeline: GetSplitSnapTimeline | undefined;
  let setSplitSnapVault: SetSplitSnapVault | undefined;
  let getCoDraw: GetCoDraw | undefined;
  let addCoDrawStroke: AddCoDrawStroke | undefined;
  let undoCoDrawStroke: UndoCoDrawStroke | undefined;
  let clearCoDraw: ClearCoDraw | undefined;
  const locations = new SequelizeLocationRepository(sequelize);
  const batteries = new SequelizeBatteryRepository(sequelize);
  const decisions = new SequelizeDecisionRepository(sequelize);
  const capsules = new SequelizeCapsuleRepository(sequelize);
  const wishes = new SequelizeWishlistRepository(sequelize);
  const memoryMaps = new SequelizeMemoryMapRepository(sequelize);
  const placeGeocoder = new NominatimGeocoder({ userAgent: config.geocoding.userAgent });
  const momentsRepo = new SequelizeMomentRepository(sequelize);
  const occasionsRepo = new SequelizeCustomOccasionRepository(sequelize);
  const watchParties = new SequelizeWatchPartyRepository(sequelize);
  const triviaQuestions = new SequelizeTriviaQuestionRepository();
  const triviaSessions = new SequelizeTriviaSessionRepository();
  const telepathyPrompts = new SequelizeTelepathyPromptRepository();
  const telepathySessions = new SequelizeTelepathySessionRepository();
  const scratchSurprises = new SequelizeScratchSurpriseRepository();
  const scratchSessions = new SequelizeScratchSessionRepository();
  const splitSnapSessions = new SequelizeSplitSnapSessionRepository();
  const splitSnapMemories = new SequelizeSplitSnapMemoryRepository();
  const coDrawSessions = new SequelizeCoDrawSessionRepository();
  const coDrawPresence = new CoDrawPresence();
  if (config.features.locationSharing) {
    const locationViews = new LocationViews({
      locations,
      couples,
      presence: realtime,
    });
    reportLocation = new UpdateLocation({
      locations,
      views: locationViews,
      publisher: realtime,
      geocoder: new NominatimGeocoder({ userAgent: config.geocoding.userAgent }),
    });
    stopLocationSharing = new StopSharing({
      locations,
      views: locationViews,
      publisher: realtime,
    });
    getLocationView = new GetDistanceView({ views: locationViews });
    getPartnerWeather = new GetPartnerWeather({
      locations,
      views: locationViews,
      provider:
        config.weatherProvider === 'open-meteo'
          ? new OpenMeteoWeatherProvider()
          : new DemoWeatherProvider(),
      source: config.weatherProvider,
    });
    locationGateway = new LocationGateway({
      updateLocation: reportLocation,
      stopSharing: stopLocationSharing,
      views: locationViews,
      publisher: realtime,
    });
  }
  if (config.features.batteryTogether) {
    const batteryViews = new BatteryViews({ batteries, couples });
    reportBattery = new UpdateBattery({
      batteries,
      views: batteryViews,
      publisher: realtime,
    });
    getBatteryView = new GetBatteryView({ views: batteryViews });
    batteryGateway = new BatteryGateway({ updateBattery: reportBattery });
  }
  if (config.features.walkieTalkie) {
    const walkieDeps = { couples, publisher: realtime };
    walkieGateway = new WalkieGateway({
      setPresence: new SetWalkiePresence(walkieDeps),
      relaySignal: new RelayWalkieSignal(walkieDeps),
    });
  }
  if (config.features.decisionRoulette) {
    const decisionViews = new DecisionViews({ decisions, couples });
    const decisionDeps = { decisions, views: decisionViews, publisher: realtime };
    getDecisionView = new GetDecisionView({ views: decisionViews });
    addDecisionIdea = new AddDecisionIdea(decisionDeps);
    deleteDecisionIdea = new DeleteDecisionIdea(decisionDeps);
    askDecision = new AskDecision(decisionDeps);
    acceptDecision = new AcceptDecision(decisionDeps);
    spinDecision = new SpinDecision(decisionDeps);
    resetDecision = new ResetDecision(decisionDeps);
    freshDecideRound = new FreshDecideRound(decisionDeps);
    getDecideHistory = new GetDecideHistory({
      decisions,
      views: decisionViews,
    });
  }
  if (config.features.watchParty) {
    const watchPartyViews = new WatchPartyViews({ parties: watchParties, couples });
    const watchPartyDeps = { parties: watchParties, views: watchPartyViews, publisher: realtime };
    getWatchParty = new GetWatchParty({ views: watchPartyViews });
    setWatchShow = new SetWatchShow(watchPartyDeps);
    setWatchReady = new SetWatchReady(watchPartyDeps);
    startWatchCountdown = new StartWatchCountdown(watchPartyDeps);
    resetWatchParty = new ResetWatchParty(watchPartyDeps);
  }
  if (config.features.coupleTrivia) {
    const triviaViews = new TriviaViews({
      sessions: triviaSessions,
      couples,
      questions: triviaQuestions,
    });
    const triviaDeps = {
      sessions: triviaSessions,
      questions: triviaQuestions,
      views: triviaViews,
      publisher: realtime,
    };
    getTrivia = new GetTrivia({ views: triviaViews });
    startTriviaRound = new StartTriviaRound(triviaDeps);
    answerTrivia = new AnswerTrivia(triviaDeps);
    nextTrivia = new NextTrivia(triviaDeps);
    resetTrivia = new ResetTrivia(triviaDeps);
    createTriviaQuestion = new CreateTriviaQuestion(triviaDeps);
  }
  if (config.features.telepathy) {
    const telepathyViews = new TelepathyViews({
      sessions: telepathySessions,
      couples,
      prompts: telepathyPrompts,
    });
    const telepathyDeps = {
      sessions: telepathySessions,
      prompts: telepathyPrompts,
      views: telepathyViews,
      publisher: realtime,
    };
    getTelepathy = new GetTelepathy({ views: telepathyViews });
    startTelepathy = new StartTelepathy(telepathyDeps);
    submitTelepathy = new SubmitTelepathyEntry(telepathyDeps);
    nextTelepathy = new NextTelepathy(telepathyDeps);
    resetTelepathy = new ResetTelepathy(telepathyDeps);
  }
  if (config.features.scratchOff) {
    const scratchViews = new ScratchViews({ sessions: scratchSessions, couples });
    const scratchDeps = {
      sessions: scratchSessions,
      surprises: scratchSurprises,
      views: scratchViews,
      publisher: realtime,
    };
    getScratch = new GetScratch({ views: scratchViews, sessions: scratchSessions });
    dealScratch = new DealScratch(scratchDeps);
    reportScratchProgress = new ReportScratchProgress(scratchDeps);
    revealScratch = new RevealScratch(scratchDeps);
    setScratchFoil = new SetScratchFoil(scratchDeps);
    resetScratch = new ResetScratch(scratchDeps);
    freshScratch = new FreshScratch(scratchDeps);
    setScratchBirthday = new SetScratchBirthday(scratchDeps);
    createPartnerScratch = new CreatePartnerScratch(scratchDeps);
    dealDailyScratch = new DealDailyScratch(scratchDeps);
    dealOccasionScratch = new DealOccasionScratch(scratchDeps);
    getScratchHistory = new GetScratchHistory({ sessions: scratchSessions, views: scratchViews });
  }
  if (config.features.coDraw) {
    const coDrawViews = new CoDrawViews({
      sessions: coDrawSessions,
      couples,
      presence: coDrawPresence,
    });
    const coDrawDeps = {
      sessions: coDrawSessions,
      views: coDrawViews,
      publisher: realtime,
    };
    getCoDraw = new GetCoDraw({ views: coDrawViews });
    addCoDrawStroke = new AddCoDrawStroke(coDrawDeps);
    undoCoDrawStroke = new UndoCoDrawStroke(coDrawDeps);
    clearCoDraw = new ClearCoDraw(coDrawDeps);
    coDrawGateway = new CoDrawGateway({
      setPresence: new SetCoDrawPresence({
        couples,
        presence: coDrawPresence,
        publisher: realtime,
        views: coDrawViews,
      }),
      relayLive: new RelayCoDrawLive({ couples, publisher: realtime }),
      endLive: new EndCoDrawLive({ couples, publisher: realtime }),
    });
  }
  if (config.features.timeCapsules) {
    const capsuleViews = new CapsuleViews({
      capsules,
      couples,
      resolveMediaUrl: resolveAvatarUrl,
    });
    const capsuleDeps = { capsules, views: capsuleViews, publisher: realtime };
    getCapsules = new GetCapsules({ views: capsuleViews });
    createCapsule = new CreateCapsule(capsuleDeps);
    openCapsule = new OpenCapsule(capsuleDeps);
    deleteCapsule = new DeleteCapsule(capsuleDeps);
  }
  if (config.features.specialMoments) {
    const momentViews = new MomentViews({
      moments: momentsRepo,
      occasions: occasionsRepo,
      couples,
      resolveMediaUrl: resolveAvatarUrl,
    });
    const momentDeps = {
      moments: momentsRepo,
      occasions: occasionsRepo,
      views: momentViews,
      publisher: realtime,
    };
    getMoments = new GetMoments({ views: momentViews });
    createMoment = new CreateMoment(momentDeps);
    deleteMoment = new DeleteMoment(momentDeps);
    respondToMoment = new RespondToMoment(momentDeps);
    createCustomOccasion = new CreateCustomOccasion(momentDeps);
    deleteCustomOccasion = new DeleteCustomOccasion(momentDeps);
  }
  const pushDevices = new SequelizePushDeviceRepository(sequelize);
  const pushNotifications = new PushNotificationService({
    devices: pushDevices,
    sender: config.fcm ? new FcmPushSender(config.fcm, logger) : new LoggingPushSender(logger),
    logger,
  });
  if (config.features.splitSnap) {
    const splitSnapViews = new SplitSnapViews({
      sessions: splitSnapSessions,
      memories: splitSnapMemories,
      couples,
      resolveMediaUrl: resolveAvatarUrl,
    });
    const splitSnapDeps = {
      sessions: splitSnapSessions,
      memories: splitSnapMemories,
      views: splitSnapViews,
      publisher: realtime,
      notifier: pushNotifications,
    };
    getSplitSnap = new GetSplitSnap(splitSnapDeps);
    startSplitSnap = new StartSplitSnap(splitSnapDeps);
    submitSplitSnap = new SubmitSplitSnap(splitSnapDeps);
    resetSplitSnap = new ResetSplitSnap(splitSnapDeps);
    getSplitSnapTimeline = new GetSplitSnapTimeline({
      memories: splitSnapMemories,
      views: splitSnapViews,
    });
    setSplitSnapVault = new SetSplitSnapVault({
      memories: splitSnapMemories,
      views: splitSnapViews,
    });
  }
  const pushTokenController = new PushTokenController({
    registerPushToken: new RegisterPushToken(pushDevices),
    unregisterPushToken: new UnregisterPushToken(pushDevices),
  });

  if (config.features.wishlist) {
    const wishlistViews = new WishlistViews({
      wishes,
      couples,
      resolveMediaUrl: resolveAvatarUrl,
    });
    const wishlistDeps = {
      wishes,
      views: wishlistViews,
      publisher: realtime,
      presence: realtime,
      notifier: pushNotifications,
    };
    getWishlist = new GetWishlist({ views: wishlistViews });
    getWish = new GetWish({ views: wishlistViews });
    createWish = new CreateWish(wishlistDeps);
    updateWish = new UpdateWish(wishlistDeps);
    deleteWish = new DeleteWish(wishlistDeps);
    changeWishStatus = new ChangeWishStatus(wishlistDeps);
    reactToWish = new ReactToWish(wishlistDeps);
    removeWishReaction = new RemoveWishReaction(wishlistDeps);
    commentOnWish = new CommentOnWish(wishlistDeps);
    deleteWishComment = new DeleteWishComment(wishlistDeps);
    confirmWishMatch = new ConfirmWishMatch(wishlistDeps);
    planWishSurprise = new PlanWishSurprise(wishlistDeps);
    endWishSurprise = new EndWishSurprise(wishlistDeps);
    pickRandomWish = new PickRandomWish({ views: wishlistViews });
    completeWish = new CompleteWish({
      ...wishlistDeps,
      createMemory: new CreateMemory({
        unitOfWork,
        couples,
        users: userRepository,
        publisher: realtime,
        presence: realtime,
        notifier: pushNotifications,
        storage: objectStorage,
        resolveMediaUrl: resolveAvatarUrl,
      }),
    });
    planWishDate = new PlanWishDate({
      ...wishlistDeps,
      upsertMeetup: new UpsertMeetup({ unitOfWork, couples }),
    });
  }

  if (config.features.memoryMap) {
    const memoryMapViews = new MemoryMapViews({
      maps: memoryMaps,
      couples,
      moments: momentsRepo,
      resolveMediaUrl: resolveAvatarUrl,
    });
    const memoryMapDeps = {
      maps: memoryMaps,
      views: memoryMapViews,
      publisher: realtime,
      presence: realtime,
      notifier: pushNotifications,
      geocoder: placeGeocoder,
    };
    getMemoryMap = new GetMemoryMap({ views: memoryMapViews });
    getMapMemory = new GetMapMemory({ views: memoryMapViews });
    createMapMemory = new CreateMapMemory(memoryMapDeps);
    updateMapMemory = new UpdateMapMemory(memoryMapDeps);
    deleteMapMemory = new DeleteMapMemory(memoryMapDeps);
    addMapMemoryMedia = new AddMapMemoryMedia(memoryMapDeps);
    getMemoryTimeline = new GetMemoryTimeline({ views: memoryMapViews, maps: memoryMaps });
    reliveMemoryDay = new ReliveMemoryDay({ views: memoryMapViews });
    searchMapPlaces = new SearchMapPlaces({ geocoder: placeGeocoder });
    reverseMapPlace = new ReverseMapPlace({ geocoder: placeGeocoder });
    createMapJourney = new CreateMapJourney(memoryMapDeps);
    updateMapJourney = new UpdateMapJourney(memoryMapDeps);
    deleteMapJourney = new DeleteMapJourney(memoryMapDeps);
    updateMapMemoryPrefs = new UpdateMapMemoryPrefs({ maps: memoryMaps, views: memoryMapViews });
  }

  const coupleController = new CoupleController({
    createHome: new CreateHome({
      unitOfWork,
      couples,
      users: userRepository,
      resolveAvatarUrl,
    }),
    joinHome: new JoinHome({ unitOfWork, couples, users: userRepository, resolveAvatarUrl }),
    getCurrentHome: new GetCurrentHome({
      couples,
      users: userRepository,
      resolveAvatarUrl,
    }),
    unlinkHome: new UnlinkHome({
      unitOfWork,
      couples,
      locations,
      batteries,
      decisions,
      capsules,
      moments: momentsRepo,
      occasions: occasionsRepo,
      watchParties,
      triviaSessions,
      telepathySessions,
      scratchSessions,
      splitSnapSessions,
      splitSnapMemories,
      coDrawSessions,
      wishes,
      memoryMaps,
      users: userRepository,
      publisher: realtime,
      presence: realtime,
      notifier: pushNotifications,
      cleanupQueue: homeCleanupQueue,
    }),
    touchPresence: new TouchPresence({ unitOfWork, couples, users: userRepository }),
    updateDistance: new UpdateDistance({ unitOfWork, couples }),
    updateMood: new UpdateMood({
      unitOfWork,
      couples,
      users: userRepository,
      publisher: realtime,
      presence: realtime,
      notifier: pushNotifications,
    }),
    listMemories: new ListMemories({ couples, resolveMediaUrl: resolveAvatarUrl }),
    createMemory: new CreateMemory({
      unitOfWork,
      couples,
      users: userRepository,
      publisher: realtime,
      presence: realtime,
      notifier: pushNotifications,
      storage: objectStorage,
      resolveMediaUrl: resolveAvatarUrl,
    }),
    createSnapUpload: new CreateSnapUpload({ couples, storage: objectStorage }),
    reactToMemory: new ReactToMemory({
      unitOfWork,
      couples,
      resolveMediaUrl: resolveAvatarUrl,
    }),
    getDailyQuestion: new GetDailyQuestion({ unitOfWork, couples }),
    answerDailyQuestion: new AnswerDailyQuestion({ unitOfWork, couples }),
    upsertMeetup: new UpsertMeetup({ unitOfWork, couples }),
    listMilestones: new ListMilestones({ couples }),
    createMilestone: new CreateMilestone({ unitOfWork, couples }),
    getLocationView,
    reportLocation,
    stopLocationSharing,
    getPartnerWeather,
    getBatteryView,
    reportBattery,
    getDecisionView,
    addDecisionIdea,
    deleteDecisionIdea,
    askDecision,
    acceptDecision,
    spinDecision,
    resetDecision,
    freshDecideRound,
    getDecideHistory,
    getWatchParty,
    setWatchShow,
    setWatchReady,
    startWatchCountdown,
    resetWatchParty,
    getTrivia,
    startTriviaRound,
    answerTrivia,
    nextTrivia,
    resetTrivia,
    createTriviaQuestion,
    getTelepathy,
    startTelepathy,
    submitTelepathy,
    nextTelepathy,
    resetTelepathy,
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
    getSplitSnap,
    startSplitSnap,
    submitSplitSnap,
    resetSplitSnap,
    getSplitSnapTimeline,
    setSplitSnapVault,
    getCoDraw,
    addCoDrawStroke,
    undoCoDrawStroke,
    clearCoDraw,
    getCapsules,
    createCapsule,
    openCapsule,
    deleteCapsule,
    getMoments,
    createMoment,
    deleteMoment,
    respondToMoment,
    createCustomOccasion,
    deleteCustomOccasion,
    getWishlist,
    getWish,
    createWish,
    updateWish,
    deleteWish,
    changeWishStatus,
    reactToWish,
    removeWishReaction,
    commentOnWish,
    deleteWishComment,
    confirmWishMatch,
    planWishSurprise,
    endWishSurprise,
    pickRandomWish,
    completeWish,
    planWishDate,
    getMemoryMap,
    getMapMemory,
    createMapMemory,
    updateMapMemory,
    deleteMapMemory,
    addMapMemoryMedia,
    getMemoryTimeline,
    reliveMemoryDay,
    searchMapPlaces,
    reverseMapPlace,
    createMapJourney,
    updateMapJourney,
    deleteMapJourney,
    updateMapMemoryPrefs,
  });
  const chatDeps = {
    unitOfWork,
    couples,
    chats: new SequelizeChatRepository(sequelize),
    users: userRepository,
    publisher: realtime,
    presence: realtime,
    notifier: pushNotifications,
    resolveMediaUrl: resolveAvatarUrl,
  };
  const sendChatMessage = new SendChatMessage(chatDeps);
  const markChatRead = new MarkChatRead(chatDeps);
  const editChatMessage = new EditChatMessage(chatDeps);
  const deleteChatMessage = new DeleteChatMessage(chatDeps);
  const chatController = new ChatController({
    sendMessage: sendChatMessage,
    listMessages: new ListChatMessages(chatDeps),
    getSummary: new GetChatSummary(chatDeps),
    markRead: markChatRead,
    editMessage: editChatMessage,
    deleteMessage: deleteChatMessage,
  });
  const chatGateway = new ChatGateway({
    couples,
    publisher: realtime,
    sendMessage: sendChatMessage,
    markRead: markChatRead,
    editMessage: editChatMessage,
    deleteMessage: deleteChatMessage,
  });
  const roleController = new RoleController({
    listRoles: new ListRoles(roleRepository),
    listPermissions: new ListPermissions(roleRepository),
    assignRole: new AssignRole({
      unitOfWork,
      roles: roleRepository,
      users: userRepository,
      authorization: authorizationService,
    }),
    removeRole: new RemoveRole({
      unitOfWork,
      roles: roleRepository,
      users: userRepository,
      authorization: authorizationService,
    }),
  });

  const spotifyGateway = new SpotifyWebClient(
    config.spotify
      ? {
          clientId: config.spotify.clientId,
          clientSecret: config.spotify.clientSecret,
          redirectUri: config.spotify.redirectUri,
        }
      : null,
  );
  const spotifyConnections = new SequelizeSpotifyConnectionRepository();
  const spotifyController = new SpotifyController({
    connectSpotify: new ConnectSpotify(spotifyGateway, new RedisOAuthStateStore(redis)),
    completeSpotify: new CompleteSpotify(
      spotifyGateway,
      new RedisOAuthStateStore(redis),
      spotifyConnections,
    ),
    getSpotifyConnection: new GetSpotifyConnection(spotifyConnections),
    disconnectSpotify: new DisconnectSpotify(spotifyConnections),
    callSpotify: new CallSpotify(spotifyGateway, spotifyConnections),
    successRedirectUrl: config.spotify?.successRedirectUrl ?? null,
    failureRedirectUrl: config.spotify?.failureRedirectUrl ?? null,
  });

  const appConfigController = new AppConfigController({
    getAppConfig: new GetAppConfig({
      features: config.features,
      realtimePath: config.realtimePath,
      vinylLimits: VINYL_LIMITS,
    }),
  });

  let vinylController: VinylController | null = null;
  let vinylGateway: VinylGateway | null = null;
  if (config.features.vinylRecords && objectStorage) {
    const records = new SequelizeVinylRepository(sequelize);
    const directory = new CoupleHomeDirectory(couples, userRepository);
    const presenter = new RecordPresenter({
      storage: objectStorage,
      directory,
      urlTtlSeconds: config.mediaUrlTtlSeconds,
    });
    const recordDeps = { unitOfWork, records, directory, storage: objectStorage, presenter };
    const delivery = { realtime, presence: realtime, notifier: pushNotifications };
    const getPlaybackState = new GetPlaybackState({ records, directory });
    const applyPlayback = new ApplyPlaybackCommand({
      unitOfWork,
      records,
      directory,
      ...delivery,
      throttle: new RedisIdempotencyStore(redis),
    });
    vinylController = new VinylController({
      createUpload: new CreateUpload({ directory, storage: objectStorage }),
      createRecord: new CreateRecord(recordDeps),
      updateRecord: new UpdateRecord(recordDeps),
      deleteRecord: new DeleteRecord(recordDeps),
      listRecords: new ListRecords(recordDeps),
      getRecord: new GetRecord(recordDeps),
      addTrack: new AddTrack(recordDeps),
      removeTrack: new RemoveTrack(recordDeps),
      sendRecord: new SendRecord({ ...recordDeps, ...delivery }),
      completeRecord: new CompleteRecord({ ...recordDeps, realtime }),
      getPlaybackState,
    });
    if (config.features.listenTogether) {
      vinylGateway = new VinylGateway({ applyPlayback, getPlaybackState, directory, homeRoom });
    }
  }

  const hapticGateway = new HapticGateway({
    sendHaptic: new SendHaptic({
      couples,
      users: userRepository,
      publisher: realtime,
      presence: realtime,
      notifier: pushNotifications,
    }),
  });

  const workers = startWorkers(config, logger, { sequelize, storage: objectStorage });

  return {
    config,
    logger,
    sequelize,
    redis,
    tokenService,
    sessionRepository,
    userRepository,
    authorizationService,
    authController,
    userController,
    coupleController,
    chatController,
    spotifyController,
    roleController,
    appConfigController,
    pushTokenController,
    vinylController,
    vinylGateway,
    locationGateway,
    batteryGateway,
    walkieGateway,
    coDrawGateway,
    hapticGateway,
    chatGateway,
    objectStorage,
    realtime,
    emailQueue,
    close: async () => {
      realtime.close();
      if (objectStorage instanceof S3ObjectStorage) {
        objectStorage.close();
      }
      await workers.close();
      await emailQueue.close();
      await homeCleanupQueue.close();
      await safeQuit(queueRedis);
      await safeQuit(redis);
      await sequelize.close();
    },
  };
}
