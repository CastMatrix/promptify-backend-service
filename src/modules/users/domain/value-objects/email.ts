import { DomainException } from '@/shared/domain/domain-exception';
import { ValueObject } from '@/shared/domain/value-object';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Email extends ValueObject<{ value: string }> {
  private constructor(value: string) {
    super({ value });
  }

  static create(raw: string): Email {
    const value = raw.trim().toLowerCase();
    if (value.length === 0 || value.length > 320 || !EMAIL_PATTERN.test(value)) {
      throw new DomainException('INVALID_EMAIL', 'Email is invalid');
    }
    return new Email(value);
  }

  get value(): string {
    return this.props.value;
  }
}
