import { DomainException } from '@/shared/domain/domain-exception';
import { Entity } from '@/shared/domain/entity';
import { isSupportedLocale, normalizeLocale, type SupportedLocale } from '@/shared/i18n/locales';
import { Email } from '@/modules/users/domain/value-objects/email';

export type UserStatus = 'active' | 'suspended' | 'deleted';

export interface UserProps {
  email: string;
  name: string;
  /** Language preference; omitted props (older fixtures) default to 'en'. */
  locale?: string;
  avatarKey: string | null;
  passwordHash: string | null;
  status: UserStatus;
  roleNames: string[];
  lastLoginAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function containsControlCharacter(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) <= 0x1f) {
      return true;
    }
  }
  return false;
}

function normalizeName(name: string): string {
  const normalized = name.trim().replace(/\s+/g, ' ');
  if (normalized.length < 1 || normalized.length > 100) {
    throw new DomainException('INVALID_NAME', 'Name must be between 1 and 100 characters');
  }
  if (containsControlCharacter(normalized)) {
    throw new DomainException('INVALID_NAME', 'Name contains invalid characters');
  }
  return normalized;
}

function assertStatus(status: string): UserStatus {
  if (status === 'active' || status === 'suspended' || status === 'deleted') {
    return status;
  }
  throw new DomainException('INVALID_STATUS', 'User status is invalid');
}

export class User extends Entity<string> {
  private email: Email;
  private name: string;
  private localeValue: SupportedLocale;
  private avatarKeyValue: string | null;
  private passwordHash: string | null;
  private status: UserStatus;
  private roleNames: string[];
  private lastLoginAt: Date | null;
  private deletedAt: Date | null;

  private constructor(id: string, props: UserProps) {
    super(id, props.createdAt, props.updatedAt);
    this.email = Email.create(props.email);
    this.name = normalizeName(props.name);
    this.localeValue = normalizeLocale(props.locale);
    this.avatarKeyValue = props.avatarKey;
    this.passwordHash = props.passwordHash;
    this.status = assertStatus(props.status);
    this.roleNames = [...props.roleNames];
    this.lastLoginAt = props.lastLoginAt;
    this.deletedAt = props.deletedAt;
  }

  static register(input: {
    id: string;
    email: string;
    name: string;
    passwordHash: string;
    now?: Date;
  }): User {
    const now = input.now ?? new Date();
    if (!input.passwordHash) {
      throw new DomainException('WEAK_PASSWORD', 'Password hash is required');
    }
    return new User(input.id, {
      email: input.email,
      name: input.name,
      avatarKey: null,
      passwordHash: input.passwordHash,
      status: 'active',
      roleNames: [],
      lastLoginAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  static registerFromOAuth(input: { id: string; email: string; name: string; now?: Date }): User {
    const now = input.now ?? new Date();
    return new User(input.id, {
      email: input.email,
      name: input.name,
      avatarKey: null,
      passwordHash: null,
      status: 'active',
      roleNames: [],
      lastLoginAt: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  static reconstitute(props: UserProps & { id: string }): User {
    return new User(props.id, props);
  }

  rename(name: string, now = new Date()): void {
    this.name = normalizeName(name);
    this.touch(now);
  }

  setLocale(locale: string, now = new Date()): void {
    const primary = locale.trim().toLowerCase().split(/[-_]/)[0] ?? '';
    if (!isSupportedLocale(primary)) {
      throw new DomainException('INVALID_LOCALE', 'Locale is not supported');
    }
    this.localeValue = primary;
    this.touch(now);
  }

  setAvatar(key: string | null, now = new Date()): void {
    const next = key?.trim() ? key.trim() : null;
    if (next && next.length > 300) {
      throw new DomainException('INVALID_AVATAR_KEY', 'Avatar key is too long');
    }
    this.avatarKeyValue = next;
    this.touch(now);
  }

  recordLogin(now = new Date()): void {
    this.ensureCanAuthenticate();
    this.lastLoginAt = now;
    this.touch(now);
  }

  ensureCanAuthenticate(): void {
    if (this.deletedAt || this.status === 'deleted') {
      throw new DomainException('ACCOUNT_UNAVAILABLE', 'Account is not available');
    }
    if (this.status !== 'active') {
      throw new DomainException('ACCOUNT_DISABLED', 'Account is disabled');
    }
  }

  softDelete(now = new Date()): void {
    if (this.deletedAt) {
      return;
    }
    this.status = 'deleted';
    this.deletedAt = now;
    this.touch(now);
  }

  hasPassword(): boolean {
    return this.passwordHash !== null && this.passwordHash.length > 0;
  }

  get emailAddress(): string {
    return this.email.value;
  }

  get displayName(): string {
    return this.name;
  }

  get locale(): SupportedLocale {
    return this.localeValue;
  }

  get avatarKey(): string | null {
    return this.avatarKeyValue;
  }

  get password(): string | null {
    return this.passwordHash;
  }

  get accountStatus(): UserStatus {
    return this.status;
  }

  get roles(): readonly string[] {
    return this.roleNames;
  }

  get lastLogin(): Date | null {
    return this.lastLoginAt;
  }

  get deleted(): Date | null {
    return this.deletedAt;
  }
}
