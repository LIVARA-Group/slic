import { Inject, Injectable } from '@nestjs/common';
import { type Account, accounts, type Database } from '@repo/database';
import type { SuccessResponse, UpdateEmailRequest, UpdateProfileRequest } from '@repo/shared';
import { eq } from 'drizzle-orm';
import { DRIZZLE } from '../database/database.constants.js';

@Injectable()
export class ProfileService {
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
  ) {}

  async update(accountId: Account['id'], body: UpdateProfileRequest): Promise<SuccessResponse> {
    await this.database
      .update(accounts)
      .set({ username: body.username, displayName: body.displayName, bio: body.bio })
      .where(eq(accounts.id, accountId));
    return { success: true };
  }

  async updateEmail(accountId: Account['id'], body: UpdateEmailRequest): Promise<SuccessResponse> {
    await this.database
      .update(accounts)
      .set({
        email: body.email,
        emailVerified: false,
      })
      .where(eq(accounts.id, accountId));
    return { success: true };
  }
}
