import { User } from '@/modules/users/domain/entities/user';
import { DomainException } from '@/shared/domain/domain-exception';

function registerUser(): User {
  return User.register({
    id: '11111111-1111-4111-8111-111111111111',
    email: 'asha@example.com',
    name: 'Asha',
    passwordHash: 'hash',
  });
}

describe('User locale preference', () => {
  it('defaults to English', () => {
    expect(registerUser().locale).toBe('en');
  });

  it('accepts supported languages and region variants', () => {
    const user = registerUser();
    user.setLocale('ta');
    expect(user.locale).toBe('ta');
    user.setLocale('hi-IN');
    expect(user.locale).toBe('hi');
    user.setLocale('EN');
    expect(user.locale).toBe('en');
  });

  it('rejects unsupported languages', () => {
    const user = registerUser();
    try {
      user.setLocale('fr');
      throw new Error('expected setLocale to throw');
    } catch (error) {
      expect(error).toBeInstanceOf(DomainException);
      expect((error as DomainException).code).toBe('INVALID_LOCALE');
    }
    expect(user.locale).toBe('en');
  });
});
