
import { Inject, Injectable } from '@nestjs/common';
import {
  type AuthChallenge,
  authChallenges,
  type CreateAuthChallenge,
  type Database,
} from '@repo/database';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { DRIZZLE } from '../../database/database.constants.js';

@Injectable()
export class ChallengeStoreService {
  constructor(
    @Inject(DRIZZLE)
    private readonly database: Database,
  ) { }

  async create(data: CreateAuthChallenge) {
    await this.database.insert(authChallenges).values(data);
  }

  async consume(
    flowId: AuthChallenge['flowId'],
    purpose: AuthChallenge['purpose'] = 'registration',
  ) {
    const now = new Date();

    const [challenge] = await this.database
      .update(authChallenges)
      .set({
        consumedAt: now,
      })
      .where(
        and(
          eq(authChallenges.flowId, flowId),
          eq(authChallenges.purpose, purpose),
          isNull(authChallenges.consumedAt),
          gt(authChallenges.expiresAt, now),
        ),
      )
      .returning();

    return challenge ?? null;
  }
}
