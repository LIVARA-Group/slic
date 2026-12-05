import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { accounts, type Database } from '@repo/database';
import type { SignUpAccountRequest } from '@repo/shared';
import { eq, or } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';
import { PasskeyService } from '../passkey/passkey.service.js';

@Injectable()
export class AccountService {
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
    private readonly passkeyService: PasskeyService,
  ) { }

  async signUp(body: SignUpAccountRequest) {
    const normalizedEmail = body.email.toLowerCase();

    const existing = await this.database.query.accounts.findFirst({
      where: or(eq(accounts.username, body.username), eq(accounts.email, normalizedEmail)),
    });

    if (existing) {
      throw new ConflictException('Username or email is already registered');
    }

    return this.passkeyService.createRegistration({
      username: body.username,
      email: normalizedEmail,
    });
  }
}
