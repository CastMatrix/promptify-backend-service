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
  ListMemories,
  ReactToMemory,
} from '@/modules/couples/application/use-cases/memories';
import {
  CreateMilestone,
  ListMilestones,
  UpsertMeetup,
} from '@/modules/couples/application/use-cases/meetup-milestones';
import { CoupleController } from '@/modules/couples/presentation/controllers/couple.controller';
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
  spotifyController: SpotifyController;
  roleController: RoleController;
  emailQueue: EmailNotificationQueue;
  close: () => Promise<void>;
}

export interface ContainerOverrides {
  googleOAuth?: GoogleOAuthClient;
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
  const userController = new UserController({
    listUsers: new ListUsers(userRepository),
    getUser: new GetUser(userRepository),
    updateUser: new UpdateUser(userRepository),
    deleteUser: new DeleteUser({
      unitOfWork,
      users: userRepository,
      roles: roleRepository,
      sessions: new AuthSessionTerminator(sessionRepository, refreshTokenRepository),
      invalidateAccess: (userId) => authorizationService.invalidate(userId),
    }),
  });
  const couples = new SequelizeCoupleRepository(sequelize);
  const coupleController = new CoupleController({
    createHome: new CreateHome({ unitOfWork, couples, users: userRepository }),
    joinHome: new JoinHome({ unitOfWork, couples, users: userRepository }),
    getCurrentHome: new GetCurrentHome({ couples, users: userRepository }),
    unlinkHome: new UnlinkHome({ unitOfWork, couples }),
    touchPresence: new TouchPresence({ unitOfWork, couples, users: userRepository }),
    updateDistance: new UpdateDistance({ unitOfWork, couples }),
    updateMood: new UpdateMood({ unitOfWork, couples, users: userRepository }),
    listMemories: new ListMemories({ couples }),
    createMemory: new CreateMemory({ unitOfWork, couples, users: userRepository }),
    reactToMemory: new ReactToMemory({ unitOfWork, couples }),
    getDailyQuestion: new GetDailyQuestion({ unitOfWork, couples }),
    answerDailyQuestion: new AnswerDailyQuestion({ unitOfWork, couples }),
    upsertMeetup: new UpsertMeetup({ unitOfWork, couples }),
    listMilestones: new ListMilestones({ couples }),
    createMilestone: new CreateMilestone({ unitOfWork, couples }),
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

  const workers = startWorkers(config, logger);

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
    spotifyController,
    roleController,
    emailQueue,
    close: async () => {
      await workers.close();
      await emailQueue.close();
      await safeQuit(queueRedis);
      await safeQuit(redis);
      await sequelize.close();
    },
  };
}
