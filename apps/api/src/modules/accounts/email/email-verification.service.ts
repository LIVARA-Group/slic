import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { accounts, type Database, emailVerifications } from '@repo/database';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { AppConfig } from '../../../platform/config/app-config.js';
import { DRIZZLE } from '../../../platform/database/database.constants.js';
import { tooSoon } from '../../../platform/http/domain-error.js';
import { EmailService } from '../../../platform/mail/email.service.js';
import { OutboxService } from '../../../platform/outbox/outbox.service.js';
import { AccountRepository } from '../../identity/index.js';

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60_000;
const hash = (token: string) => createHash('sha256').update(token).digest();

@Injectable()
export class EmailVerificationService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly accounts: AccountRepository,
    private readonly mail: EmailService,
    private readonly outbox: OutboxService,
    private readonly config: AppConfig,
  ) {}

  onModuleInit() {
    this.outbox.register('email.verification', ({ accountId }) => this.deliver(accountId));
    this.outbox.register('email.notice', ({ to, message }) =>
      this.mail.sendSecurityNotice(to, message),
    );
  }

  /** User-requested resend: queued, and limited to one a minute per account. */
  async resend(accountId: string): Promise<void> {
    const account = await this.accounts.findById(accountId);
    if (!account) throw new BadRequestException('Account not found');
    if (account.emailVerified) throw new BadRequestException('Email is already verified');
    const [last] = await this.database
      .select({ createdAt: emailVerifications.createdAt })
      .from(emailVerifications)
      .where(eq(emailVerifications.accountId, accountId))
      .orderBy(desc(emailVerifications.createdAt))
      .limit(1);
    if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) throw tooSoon();
    await this.outbox.enqueue(this.database, 'email.verification', { accountId });
  }

  /** Job handler. The token exists in plain text only inside the outgoing message. */
  async deliver(accountId: string): Promise<void> {
    const account = await this.accounts.findById(accountId);
    if (!account || account.emailVerified) return;
    const token = randomBytes(32).toString('base64url');
    await this.database.transaction(async (tx) => {
      await tx
        .update(emailVerifications)
        .set({ usedAt: new Date() })
        .where(and(eq(emailVerifications.accountId, accountId), isNull(emailVerifications.usedAt)));
      await tx.insert(emailVerifications).values({
        accountId,
        email: account.email,
        tokenHash: hash(token),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
      });
    });
    const url = new URL(`/verify/${token}`, this.config.http.webAppUrl);
    await this.mail.sendVerificationEmail(account.email, url.toString());
  }

  async confirm(token: string): Promise<void> {
    const now = new Date();
    await this.database.transaction(async (tx) => {
      const [verification] = await tx
        .update(emailVerifications)
        .set({ usedAt: now })
        .where(
          and(
            eq(emailVerifications.tokenHash, hash(token)),
            isNull(emailVerifications.usedAt),
            gt(emailVerifications.expiresAt, now),
          ),
        )
        .returning();
      const [updated] = verification
        ? await tx
            .update(accounts)
            .set({ emailVerified: true })
            .where(
              and(
                eq(accounts.id, verification.accountId),
                // Links sent before this release carry no address.
                verification.email ? eq(accounts.email, verification.email) : undefined,
              ),
            )
            .returning({ id: accounts.id })
        : [];
      if (!updated) throw new BadRequestException('Invalid or expired verification token');
    });
  }
}
