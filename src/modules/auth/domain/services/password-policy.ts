import { DomainException } from '@/shared/domain/domain-exception';

export function passwordPolicyViolation(password: string): string | null {
  if (password.length < 12) {
    return 'Password must be at least 12 characters';
  }
  if (password.length > 128) {
    return 'Password must be at most 128 characters';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include a lowercase letter';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include an uppercase letter';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include a number';
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include a symbol';
  }
  return null;
}

export function assertStrongPassword(password: string): void {
  const violation = passwordPolicyViolation(password);
  if (violation) {
    throw new DomainException('WEAK_PASSWORD', violation);
  }
}
