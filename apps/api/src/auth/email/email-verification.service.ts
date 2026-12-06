import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Account, Database } from '@repo/database';
import { accounts, emailVerifications } from '@repo/database';
import type { ValidateVerifyTokenResponse } from '@repo/shared';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';
import { EmailService } from '../../email/email.service.js';

const TOKEN_BYTES = 32;
const TOKEN_TTL = 24 * 60 * 60 * 1000; // 24hr

@Injectable()
export class EmailVerificationService {
  constructor(
    @Inject(DRIZZLE)
    private readonly db: Database,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}

  private hashToken(token: string): Buffer {
    return createHash('sha256').update(token).digest();
  }

  private async createToken(accountId: Account['id']): Promise<string> {
    const account = await this.isVerified(accountId);

    if (account.emailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const tokenHash = this.hashToken(token);
    const now = new Date();

    await this.db.transaction(async (tx) => {
      await tx
        .update(emailVerifications)
        .set({ usedAt: now })
        .where(
          and(eq(emailVerifications.accountId, account.id), isNull(emailVerifications.usedAt)),
        );

      await tx.insert(emailVerifications).values({
        accountId: account.id,
        tokenHash,
        expiresAt: new Date(now.getTime() + TOKEN_TTL),
      });
    });

    return token;
  }

  async isVerified(
    accountId: Account['id'],
  ): Promise<Pick<Account, 'id' | 'email' | 'emailVerified'>> {
    const [account] = await this.db
      .select({
        id: accounts.id,
        email: accounts.email,
        emailVerified: accounts.emailVerified,
      })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);

    if (!account) {
      throw new BadRequestException('Account not found');
    }

    return account;
  }

  async send(accountId: Account['id']): Promise<void> {
    const account = await this.isVerified(accountId);

    if (account.emailVerified) {
      throw new BadRequestException('Email is already verified');
    }

    const token = await this.createToken(accountId);

    const verificationUrl = new URL(
      `/verify/${token}`,
      this.config.getOrThrow<string>('CORS_ORIGIN'),
    );

    await this.emailService.sendVerificationEmail(account.email, verificationUrl.toString());
  }

  async verify(token: string): Promise<ValidateVerifyTokenResponse> {
    const [verification] = await this.db
      .select({ id: emailVerifications.id })
      .from(emailVerifications)
      .where(
        and(
          eq(emailVerifications.tokenHash, this.hashToken(token)),
          isNull(emailVerifications.usedAt),
          gt(emailVerifications.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!verification) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    return { valid: true };
  }

  async confirm(token: string): Promise<void> {
    const now = new Date();

    await this.db.transaction(async (tx) => {
      // Consume the token atomically. Only one request can succeed.
      const [verification] = await tx
        .update(emailVerifications)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailVerifications.tokenHash, this.hashToken(token)),
            isNull(emailVerifications.usedAt),
            gt(emailVerifications.expiresAt, now),
          ),
        )
        .returning({
          accountId: emailVerifications.accountId,
        });

      if (!verification) {
        throw new BadRequestException('Invalid or expired verification token');
      }

      await tx
        .update(accounts)
        .set({
          emailVerified: true,
          updatedAt: now,
        })
        .where(eq(accounts.id, verification.accountId));
    });
  }
}
