import { DomainException } from '@/shared/domain/domain-exception';
import { AuthenticationError, AuthorizationError } from '@/shared/errors/app-error';
import { Email } from '@/modules/users/domain/value-objects/email';
import type { UserRepository } from '@/modules/users/domain/repositories/user-repository';
import type { PasswordHasher } from '@/modules/auth/application/interfaces/password-hasher';
import type { SessionIssuer } from '@/modules/auth/application/services/session-issuer';
import type { AuthResult, ClientMetadata } from '@/modules/auth/application/dto/auth-result';

const INVALID_CREDENTIALS = 'Invalid email or password';

export class LoginUser {
  constructor(
    private readonly dependencies: {
      users: UserRepository;
      passwordHasher: PasswordHasher;
      sessionIssuer: SessionIssuer;
    },
  ) {}

  async execute(
    input: { email: string; password: string },
    meta: ClientMetadata,
  ): Promise<AuthResult> {
    const email = Email.create(input.email);
    const user = await this.dependencies.users.findByEmail(email.value);
    const hash = user?.hasPassword()
      ? (user.password ?? this.dependencies.passwordHasher.dummyHash)
      : this.dependencies.passwordHasher.dummyHash;
    const matches = await this.dependencies.passwordHasher.verify(hash, input.password);

    if (!user || !user.hasPassword() || !matches) {
      throw new AuthenticationError(INVALID_CREDENTIALS);
    }

    try {
      user.ensureCanAuthenticate();
    } catch (error) {
      if (error instanceof DomainException && error.code === 'ACCOUNT_DISABLED') {
        throw new AuthorizationError('Account is disabled', null, { cause: error });
      }
      throw new AuthenticationError(INVALID_CREDENTIALS, null, { cause: error });
    }

    return this.dependencies.sessionIssuer.issue(user, meta);
  }
}
