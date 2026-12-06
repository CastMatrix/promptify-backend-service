import { Algorithm, hash, verify } from '@node-rs/argon2';
import type { PasswordHasher } from '@/modules/auth/application/interfaces/password-hasher';

export interface Argon2Options {
  memoryCost: number;
  timeCost: number;
  parallelism: number;
}

export class Argon2PasswordHasher implements PasswordHasher {
  readonly dummyHash: string;

  private constructor(
    private readonly options: Argon2Options,
    dummyHash: string,
  ) {
    this.dummyHash = dummyHash;
  }

  static async create(options: Argon2Options): Promise<Argon2PasswordHasher> {
    const dummyHash = await hash('not-a-real-password', {
      algorithm: Algorithm.Argon2id,
      memoryCost: options.memoryCost,
      timeCost: options.timeCost,
      parallelism: options.parallelism,
    });
    return new Argon2PasswordHasher(options, dummyHash);
  }

  async hash(password: string): Promise<string> {
    return hash(password, {
      algorithm: Algorithm.Argon2id,
      memoryCost: this.options.memoryCost,
      timeCost: this.options.timeCost,
      parallelism: this.options.parallelism,
    });
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    try {
      return await verify(passwordHash, password);
    } catch {
      return false;
    }
  }
}
