import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export class RecoveryPhraseCrypto {
  private readonly secret: Buffer;

  constructor(@Inject(ConfigService) config: ConfigService) {
    const secret = config.getOrThrow<string>('RECOVERY_PHRASE_SECRET');

    if (!/^[a-f\d]{64}$/i.test(secret)) {
      throw new Error('RECOVERY_PHRASE_SECRET must be a 32-byte hexadecimal secret');
    }

    this.secret = Buffer.from(secret, 'hex');
  }

  private normalize(phrase: string): string {
    return phrase.normalize('NFKD').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  hash(phrase: string): string {
    return createHmac('sha256', this.secret).update(this.normalize(phrase)).digest('hex');
  }

  verify(phrase: string, storedHash: string): boolean {
    if (!/^[a-f\d]{64}$/i.test(storedHash)) {
      return false;
    }

    const candidate = Buffer.from(this.hash(phrase), 'hex');
    const stored = Buffer.from(storedHash, 'hex');

    return timingSafeEqual(candidate, stored);
  }
}
