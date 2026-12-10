import { DomainException } from '@/shared/domain/domain-exception';
import { User } from '@/modules/users/domain/entities/user';
import { Email } from '@/modules/users/domain/value-objects/email';
import { passwordPolicyViolation } from '@/modules/auth/domain/services/password-policy';
import { buildUser } from '@/database/factories/user.factory';

describe('user domain', () => {
  it('normalizes email addresses', () => {
    expect(Email.create('  Ada@Example.com ').value).toBe('ada@example.com');
    expect(() => Email.create('not-an-email')).toThrow(DomainException);
  });

  it('protects name and authentication invariants', () => {
    const user = buildUser();
    expect(user.accountStatus).toBe('active');
    expect(user.hasPassword()).toBe(true);
    user.rename('  Ada   Lovelace ');
    expect(user.displayName).toBe('Ada Lovelace');
    expect(() => user.rename('   ')).toThrow(DomainException);

    user.softDelete();
    expect(user.accountStatus).toBe('deleted');
    expect(() => user.recordLogin()).toThrow(DomainException);
  });

  it('rejects suspended accounts separately from deleted accounts', () => {
    const suspended = User.reconstitute({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'ada@example.com',
      name: 'Ada',
      avatarKey: null,
      passwordHash: 'hash',
      status: 'suspended',
      roleNames: ['user'],
      lastLoginAt: null,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(() => suspended.ensureCanAuthenticate()).toThrow(/disabled/i);
  });

  it('enforces the password policy', () => {
    expect(passwordPolicyViolation('short')).toMatch(/12/);
    expect(passwordPolicyViolation('alllowercase12!')).toMatch(/uppercase/);
    expect(passwordPolicyViolation('Sup3r-Secret!')).toBeNull();
  });
});
