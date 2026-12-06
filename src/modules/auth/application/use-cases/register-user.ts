import { randomUUID } from 'node:crypto';
import type { UnitOfWork } from '@/shared/application/interfaces/unit-of-work';
import type { EventDispatcher } from '@/events/event-dispatcher';
import { ConflictError } from '@/shared/errors/app-error';
import { assertStrongPassword } from '@/modules/auth/domain/services/password-policy';
import type { PasswordHasher } from '@/modules/auth/application/interfaces/password-hasher';
import type { AuthResult, ClientMetadata } from '@/modules/auth/application/dto/auth-result';
import type { SessionIssuer } from '@/modules/auth/application/services/session-issuer';
import { User } from '@/modules/users/domain/entities/user';
import { Email } from '@/modules/users/domain/value-objects/email';
import { UserRegisteredEvent } from '@/modules/users/domain/events/user-registered.event';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { RoleRepository } from '@/modules/roles/domain/repositories/role-repository';
import { ROLE_USER } from '@/shared/constants/auth';
import { DomainException } from '@/shared/domain/domain-exception';

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export class RegisterUser {
  constructor(
    private readonly dependencies: {
      unitOfWork: UnitOfWork;
      users: UserRepository;
      roles: RoleRepository;
      passwordHasher: PasswordHasher;
      sessionIssuer: SessionIssuer;
      events: EventDispatcher;
    },
  ) {}

  async execute(input: RegisterUserInput, meta: ClientMetadata): Promise<AuthResult> {
    assertStrongPassword(input.password);
    const email = Email.create(input.email);
    const passwordHash = await this.dependencies.passwordHasher.hash(input.password);
    const user = User.register({
      id: randomUUID(),
      email: email.value,
      name: input.name,
      passwordHash,
    });

    try {
      await this.dependencies.unitOfWork.execute(async (ctx) => {
        const existing = await this.dependencies.users.findByEmail(email.value, ctx, {
          lock: true,
        });
        if (existing) {
          throw new ConflictError('An account with this email already exists');
        }
        const role = await this.dependencies.roles.findByName(ROLE_USER, ctx);
        if (!role) {
          throw new DomainException('ROLE_NOT_FOUND', 'Default user role is not configured');
        }
        await this.dependencies.users.save(user, ctx);
        await this.dependencies.roles.assign(user.id, role.id, ctx);
      });
    } catch (error) {
      if (error instanceof DomainException && error.code === 'EMAIL_ALREADY_EXISTS') {
        throw new ConflictError('An account with this email already exists', null, {
          cause: error,
        });
      }
      throw error;
    }

    const result = await this.dependencies.sessionIssuer.issue(user, meta);
    await this.dependencies.events.dispatch(new UserRegisteredEvent(user.id, user.emailAddress));
    return result;
  }
}
