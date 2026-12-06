import type { CurrentUserDto } from '@/modules/users/application/dto/user.dto';

export interface AuthResult {
  user: CurrentUserDto;
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export interface ClientMetadata {
  userAgent: string | null;
  ipAddress: string | null;
}
