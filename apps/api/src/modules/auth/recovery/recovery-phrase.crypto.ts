import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../../../platform/config/app-config.js';

@Injectable()
export class RecoveryPhraseCrypto {
  private readonly secret: Buffer;

  constructor(config: AppConfig) {
    this.secret = Buffer.from(config.auth.secret, 'hex');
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
