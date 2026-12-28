import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { type Account, accounts, type Database } from '@repo/database';
import type { SuccessResponse, UpdateEmailRequest, UpdateProfileRequest } from '@repo/shared';
import { eq } from 'drizzle-orm';
import { EmailVerificationService } from '../auth/email/email-verification.service.js';
import { DRIZZLE } from '../database/database.constants.js';

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  async update(accountId: Account['id'], body: UpdateProfileRequest): Promise<SuccessResponse> {
    try {
      await this.database
        .update(accounts)
        .set({ username: body.username, displayName: body.displayName, bio: body.bio })
        .where(eq(accounts.id, accountId));
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Username is already in use');
      throw error;
    }
    return { success: true };
  }

  async updateEmail(accountId: Account['id'], body: UpdateEmailRequest): Promise<SuccessResponse> {
    try {
      await this.database
        .update(accounts)
        .set({
          email: body.email.trim().toLowerCase(),
          emailVerified: false,
        })
        .where(eq(accounts.id, accountId));
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Email is already in use');
      throw error;
    }

    try {
      await this.emailVerification.send(accountId);
    } catch (error) {
      // The address has changed; the account page still exposes a resend action.
      this.logger.error(
        `Email verification could not be sent for account ${accountId}: ${String(error)}`,
      );
    }
    return { success: true };
  }

  private isUniqueViolation(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) return false;
    if ('code' in error && error.code === '23505') return true;
    return 'cause' in error && this.isUniqueViolation(error.cause);
  }
}
