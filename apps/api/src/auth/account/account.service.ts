import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { type Account, accounts, type Database } from '@repo/database';
import type {
  AuthWhoamiResponse,
  PasskeyRegistrationResponse,
  SignUpAccountRequest,
} from '@repo/shared';
import { eq, or } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';
import { StorageService } from '../../storage/storage.service.js';
import { PasskeyService } from '../passkey/passkey.service.js';

@Injectable()
export class AccountService {
  constructor(
    @Inject(DRIZZLE) private readonly database: Database,
    private readonly passkeyService: PasskeyService,
    private readonly storage: StorageService,
  ) {}

  async whoami(accountId: Account['id']): Promise<AuthWhoamiResponse> {
    const [account] = await this.database
      .select({
        id: accounts.id,
        username: accounts.username,
        email: accounts.email,
        emailVerified: accounts.emailVerified,
        displayName: accounts.displayName,
        bio: accounts.bio,
        imageUrl: accounts.imageUrl,
        createdAt: accounts.createdAt,
      })
      .from(accounts)
      .where(eq(accounts.id, accountId))
      .limit(1);

    if (!account) {
      throw new BadRequestException('Account not found');
    }

    return {
      ...account,
      imageUrl: account.imageUrl ? this.storage.getPublicUrl(account.imageUrl) : null,
    };
  }

  async create(body: SignUpAccountRequest): Promise<PasskeyRegistrationResponse> {
    const normalizedEmail = body.email.toLowerCase();
    const existing = await this.database.query.accounts.findFirst({
      where: or(eq(accounts.username, body.username), eq(accounts.email, normalizedEmail)),
    });
    if (existing) throw new ConflictException('Username or email is already registered');
    return this.passkeyService.createRegistration({
      username: body.username,
      email: normalizedEmail,
    });
  }
}
