import { randomUUID } from 'node:crypto';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { EventDispatcher } from '@/events/event-dispatcher';
import { DomainException } from '@/shared/domain/domain-exception';
import { AuthenticationError, AuthorizationError, ConflictError } from '@/shared/errors/app-error';
import { ROLE_USER } from '@/shared/constants/auth';
import { OAuthAccount } from '@/modules/auth/domain/entities/oauth-account';
import type { OAuthAccountRepository } from '@/modules/auth/domain/repositories/oauth-account-repository';
import type { GoogleOAuthClient } from '@/modules/auth/application/interfaces/google-oauth-client';
import type { SessionIssuer } from '@/modules/auth/application/services/session-issuer';
import type { AuthResult, ClientMetadata } from '@/modules/auth/application/dto/auth-result';
import { User } from '@/modules/users/domain/entities/user';
import { Email } from '@/modules/users/domain/value-objects/email';
import { UserRegisteredEvent } from '@/modules/users/domain/events/user-registered.event';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { RoleRepository } from '@/modules/roles/domain/repositories/role-repository';

const GOOGLE = 'google';

export class BeginGoogleOAuth {
  constructor(private readonly google: GoogleOAuthClient) {}

  execute(state: string): string {
    return this.google.buildAuthorizationUrl(state);
  }
}

export class CompleteGoogleOAuth {
  constructor(
    private readonly dependencies: {
      google: GoogleOAuthClient;
      unitOfWork: UnitOfWork;
      users: UserRepository;
      roles: RoleRepository;
      oauthAccounts: OAuthAccountRepository;
      sessionIssuer: SessionIssuer;
      events: EventDispatcher;
    },
  ) {}

  async execute(code: string, meta: ClientMetadata): Promise<AuthResult> {
    let identity;
    try {
      identity = await this.dependencies.google.exchangeCode(code);
    } catch (error) {
      if (error instanceof AuthenticationError) {
        throw error;
      }
      throw new AuthenticationError('Google authentication failed', null, { cause: error });
    }

    if (!identity.emailVerified) {
      throw new AuthenticationError('Google account email is not verified');
    }

    const email = Email.create(identity.email);
    const linked = await this.dependencies.oauthAccounts.findByProvider(
      GOOGLE,
      identity.providerUserId,
    );
    if (linked) {
      const user = await this.dependencies.users.findById(linked.userId);
      if (!user) {
        throw new AuthenticationError('Google authentication failed');
      }
      this.assertCanSignIn(user);
      return this.dependencies.sessionIssuer.issue(user, meta);
    }

    const byEmail = await this.dependencies.users.findByEmail(email.value);
    if (byEmail) {
      this.assertCanSignIn(byEmail);
      const existingProvider = await this.dependencies.oauthAccounts.findByUserAndProvider(
        byEmail.id,
        GOOGLE,
      );
      if (existingProvider && existingProvider.providerUserId !== identity.providerUserId) {
        throw new ConflictError('This email is already linked to a different Google account');
      }
      if (!existingProvider) {
        await this.dependencies.unitOfWork.execute(async (ctx) => {
          await this.dependencies.oauthAccounts.save(
            OAuthAccount.link({
              id: randomUUID(),
              userId: byEmail.id,
              provider: GOOGLE,
              providerUserId: identity.providerUserId,
              email: email.value,
            }),
            ctx,
          );
        });
      }
      return this.dependencies.sessionIssuer.issue(byEmail, meta);
    }

    const user = User.registerFromOAuth({
      id: randomUUID(),
      email: email.value,
      name: identity.name,
    });
    await this.dependencies.unitOfWork.execute(async (ctx) => {
      const role = await this.dependencies.roles.findByName(ROLE_USER, ctx);
      if (!role) {
        throw new DomainException('ROLE_NOT_FOUND', 'Default user role is not configured');
      }
      await this.dependencies.users.save(user, ctx);
      await this.dependencies.roles.assign(user.id, role.id, ctx);
      await this.dependencies.oauthAccounts.save(
        OAuthAccount.link({
          id: randomUUID(),
          userId: user.id,
          provider: GOOGLE,
          providerUserId: identity.providerUserId,
          email: email.value,
        }),
        ctx,
      );
    });
    const result = await this.dependencies.sessionIssuer.issue(user, meta);
    await this.dependencies.events.dispatch(new UserRegisteredEvent(user.id, user.emailAddress));
    return result;
  }

  private assertCanSignIn(user: User): void {
    try {
      user.ensureCanAuthenticate();
    } catch (error) {
      if (error instanceof DomainException && error.code === 'ACCOUNT_DISABLED') {
        throw new AuthorizationError('Account is disabled', null, { cause: error });
      }
      throw new AuthenticationError('Google authentication failed', null, { cause: error });
    }
  }
}
