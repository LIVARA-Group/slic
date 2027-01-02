import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { Database } from '@repo/database';
import type { SuccessResponse, UpdateEmailRequest, UpdateProfileRequest } from '@repo/shared';
import { DRIZZLE } from '../../platform/database/database.constants.js';
import { isUniqueViolation } from '../../platform/http/error.filter.js';
import { OutboxService } from '../../platform/outbox/outbox.service.js';
import { AuditLog } from '../audit/index.js';
import { AccountRepository } from '../identity/index.js';

@Injectable()
export class ProfileService {
  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly accounts: AccountRepository,
    private readonly outbox: OutboxService,
    private readonly audit: AuditLog,
  ) {}

  async update(accountId: string, body: UpdateProfileRequest): Promise<SuccessResponse> {
    const { username, displayName, bio } = body;
    try {
      await this.accounts.update(this.database, accountId, { username, displayName, bio });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Username is already in use');
      throw error;
    }
    return { success: true };
  }

  async updateEmail(accountId: string, body: UpdateEmailRequest): Promise<SuccessResponse> {
    const email = body.email.trim().toLowerCase();
    try {
      await this.database.transaction(async (tx) => {
        const before = await this.accounts.findById(accountId, tx);
        if (!before || before.email === email) return;
        await this.accounts.update(tx, accountId, { email, emailVerified: false });
        await this.outbox.enqueue(tx, 'email.verification', { accountId });
        await this.outbox.enqueue(tx, 'email.notice', {
          to: before.email,
          message: 'The email address of your account was changed.',
        });
        await this.audit.record(tx, { type: 'email_changed', accountId });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Email is already in use');
      throw error;
    }
    return { success: true };
  }
}
