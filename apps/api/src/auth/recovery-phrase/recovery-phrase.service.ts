import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  type Account,
  accountRecoveryPhrases,
  type Database,
  type RecoveryPhrase,
} from '@repo/database';
import type {
  ActiveRecoveryPhrasesResponse,
  ConfirmRecoveryPhraseRequest,
  SuccessResponse,
} from '@repo/shared';
import { generateMnemonic, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { and, eq } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';
import { RecoveryPhraseCrypto } from './recovery-phrase.crypto.js';

@Injectable()
export class RecoveryPhraseService {
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
    private readonly recoveryPhraseCrypto: RecoveryPhraseCrypto,
  ) {}

  async get(accountId: Account['id']): Promise<ActiveRecoveryPhrasesResponse> {
    return this.database
      .select({
        id: accountRecoveryPhrases.id,
        confirmedAt: accountRecoveryPhrases.confirmedAt,
        usedAt: accountRecoveryPhrases.usedAt,
      })
      .from(accountRecoveryPhrases)
      .where(eq(accountRecoveryPhrases.accountId, accountId));
  }

  async delete(accountId: Account['id'], phraseId: RecoveryPhrase['id']): Promise<SuccessResponse> {
    await this.database
      .delete(accountRecoveryPhrases)
      .where(
        and(
          eq(accountRecoveryPhrases.accountId, accountId),
          eq(accountRecoveryPhrases.id, phraseId),
        ),
      );

    return { success: true };
  }

  async generate(accountId: Account['id']): Promise<ConfirmRecoveryPhraseRequest> {
    const phrase = generateMnemonic(wordlist, 128);
    const phraseHash = this.recoveryPhraseCrypto.hash(phrase);

    const existing = await this.database.query.accountRecoveryPhrases.findFirst({
      where: eq(accountRecoveryPhrases.accountId, accountId),
    });

    if (existing?.confirmedAt) {
      throw new ConflictException('Recovery phrase already configured');
    }

    if (existing) {
      await this.database
        .update(accountRecoveryPhrases)
        .set({
          phraseHash,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(accountRecoveryPhrases.accountId, accountId));
    } else {
      await this.database.insert(accountRecoveryPhrases).values({
        accountId,
        phraseHash,
      });
    }

    return { phrase };
  }

  async confirm(accountId: Account['id'], phrase: string): Promise<SuccessResponse> {
    const recovery = await this.database.query.accountRecoveryPhrases.findFirst({
      where: eq(accountRecoveryPhrases.accountId, accountId),
    });

    if (!recovery || recovery.confirmedAt || recovery.usedAt) {
      throw new NotFoundException('Recovery phrase not found');
    }

    if (!this.recoveryPhraseCrypto.verify(phrase, recovery.phraseHash)) {
      throw new ConflictException('Recovery phrase does not match');
    }

    await this.database
      .update(accountRecoveryPhrases)
      .set({
        confirmedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(accountRecoveryPhrases.id, recovery.id));

    return { success: true };
  }

  async verify(accountId: Account['id'], phrase: string): Promise<SuccessResponse> {
    if (!validateMnemonic(phrase, wordlist)) {
      throw new NotFoundException('Recovery phrase not found');
    }

    const recovery = await this.database.query.accountRecoveryPhrases.findFirst({
      where: eq(accountRecoveryPhrases.accountId, accountId),
    });

    if (
      !recovery?.confirmedAt ||
      recovery?.usedAt ||
      !recovery ||
      !this.recoveryPhraseCrypto.verify(phrase, recovery.phraseHash)
    ) {
      throw new NotFoundException('Recovery phrase not found');
    }

    return { success: true };
  }
}
