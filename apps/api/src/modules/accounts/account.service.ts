import { BadRequestException, Injectable } from '@nestjs/common';
import type { AuthWhoamiResponse } from '@repo/shared';
import { StorageService } from '../../platform/storage/storage.service.js';
import { AccountRepository } from '../identity/index.js';

@Injectable()
export class AccountService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly storage: StorageService,
  ) {}

  async whoami(accountId: string): Promise<AuthWhoamiResponse> {
    const account = await this.accounts.findById(accountId);
    if (!account) throw new BadRequestException('Account not found');
    const { id, username, email, emailVerified, displayName, bio, imageUrl, createdAt } = account;
    return {
      id,
      username,
      email,
      emailVerified,
      displayName,
      bio,
      createdAt,
      imageUrl: imageUrl ? this.storage.getPublicUrl(imageUrl) : null,
    };
  }
}
